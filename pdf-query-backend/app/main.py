from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import fitz
import numpy as np
from sentence_transformers import SentenceTransformer
import faiss
from typing import List, Dict, Optional
import io

app = FastAPI()

# Disable CORS. Do not remove this for full-stack development.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allows all origins
    allow_credentials=True,
    allow_methods=["*"],  # Allows all methods
    allow_headers=["*"],  # Allows all headers
)

model = None
pdf_store = {}

def get_model():
    global model
    if model is None:
        model = SentenceTransformer('all-MiniLM-L6-v2')
    return model

class QueryRequest(BaseModel):
    pdf_id: str
    question: str

class PDFChunk:
    def __init__(self, text: str, page_num: int, chunk_id: int):
        self.text = text
        self.page_num = page_num
        self.chunk_id = chunk_id

class PDFDocument:
    def __init__(self, pdf_id: str):
        self.pdf_id = pdf_id
        self.chunks: List[PDFChunk] = []
        self.embeddings = None
        self.index = None

def extract_text_from_pdf(pdf_bytes: bytes) -> List[Dict]:
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    pages_data = []
    
    for page_num in range(len(doc)):
        page = doc[page_num]
        text = page.get_text()
        pages_data.append({
            "page_num": page_num + 1,
            "text": text
        })
    
    doc.close()
    return pages_data

def chunk_text(text: str, chunk_size: int = 500, overlap: int = 100) -> List[str]:
    words = text.split()
    chunks = []
    
    for i in range(0, len(words), chunk_size - overlap):
        chunk = ' '.join(words[i:i + chunk_size])
        if chunk.strip():
            chunks.append(chunk)
    
    return chunks

def create_embeddings_and_index(chunks: List[PDFChunk]) -> tuple:
    texts = [chunk.text for chunk in chunks]
    model_instance = get_model()
    embeddings = model_instance.encode(texts, convert_to_numpy=True)
    
    dimension = embeddings.shape[1]
    index = faiss.IndexFlatL2(dimension)
    index.add(embeddings.astype('float32'))
    
    return embeddings, index

@app.get("/healthz")
async def healthz():
    return {"status": "ok"}

@app.post("/upload-pdf")
async def upload_pdf(file: UploadFile = File(...)):
    if not file.filename.endswith('.pdf'):
        raise HTTPException(status_code=400, detail="Only PDF files are allowed")
    
    pdf_bytes = await file.read()
    pdf_id = file.filename
    
    pages_data = extract_text_from_pdf(pdf_bytes)
    
    pdf_doc = PDFDocument(pdf_id)
    chunk_id = 0
    
    for page_data in pages_data:
        page_num = page_data["page_num"]
        text = page_data["text"]
        
        chunks = chunk_text(text)
        for chunk_text_str in chunks:
            pdf_doc.chunks.append(PDFChunk(chunk_text_str, page_num, chunk_id))
            chunk_id += 1
    
    if len(pdf_doc.chunks) == 0:
        raise HTTPException(status_code=400, detail="No text found in PDF")
    
    pdf_doc.embeddings, pdf_doc.index = create_embeddings_and_index(pdf_doc.chunks)
    
    pdf_store[pdf_id] = pdf_doc
    
    return {
        "pdf_id": pdf_id,
        "total_pages": len(pages_data),
        "total_chunks": len(pdf_doc.chunks),
        "message": "PDF uploaded and processed successfully"
    }

@app.post("/query")
async def query_pdf(request: QueryRequest):
    if request.pdf_id not in pdf_store:
        raise HTTPException(status_code=404, detail="PDF not found. Please upload the PDF first.")
    
    pdf_doc = pdf_store[request.pdf_id]
    
    model_instance = get_model()
    question_embedding = model_instance.encode([request.question], convert_to_numpy=True)
    
    k = min(5, len(pdf_doc.chunks))
    distances, indices = pdf_doc.index.search(question_embedding.astype('float32'), k)
    
    results = []
    for i, idx in enumerate(indices[0]):
        chunk = pdf_doc.chunks[idx]
        results.append({
            "text": chunk.text,
            "page_number": chunk.page_num,
            "relevance_score": float(1 / (1 + distances[0][i]))
        })
    
    return {
        "question": request.question,
        "answers": results
    }

@app.get("/pdfs")
async def list_pdfs():
    return {
        "pdfs": [
            {
                "pdf_id": pdf_id,
                "total_chunks": len(pdf_doc.chunks)
            }
            for pdf_id, pdf_doc in pdf_store.items()
        ]
    }
