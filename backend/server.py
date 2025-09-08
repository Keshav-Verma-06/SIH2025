from fastapi import FastAPI, APIRouter, File, UploadFile, HTTPException, Depends, Form, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.responses import JSONResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timedelta, timezone
import jwt
from passlib.context import CryptContext
import json
import tempfile
import aiofiles
from google.cloud import vision
from google.oauth2 import service_account
from PIL import Image
import pdf2image
import cv2
import numpy as np
import io
import magic
import hashlib
import asyncio
import bcrypt

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# JWT Configuration
SECRET_KEY = "academic_cert_validator_secret_key_jharkhand_2025"
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24  # 24 hours

# Password hashing
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# Security
security = HTTPBearer()

# Create the main app
app = FastAPI(
    title="Academic Certificate Authenticity Validator",
    description="Government of Jharkhand - Certificate Validation System",
    version="1.0.0"
)

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Setup Google Vision API
GOOGLE_CREDENTIALS_PATH = ROOT_DIR / "google_credentials.json"
os.environ["GOOGLE_APPLICATION_CREDENTIALS"] = str(GOOGLE_CREDENTIALS_PATH)

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Initialize Vision API client
try:
    credentials = service_account.Credentials.from_service_account_file(
        GOOGLE_CREDENTIALS_PATH,
        scopes=["https://www.googleapis.com/auth/cloud-platform"]
    )
    vision_client = vision.ImageAnnotatorClient(credentials=credentials)
    logger.info("Google Vision API client initialized successfully")
except Exception as e:
    logger.error(f"Failed to initialize Vision API client: {str(e)}")
    vision_client = None

# Create upload directories
UPLOAD_DIR = ROOT_DIR / "uploads"
TEMP_DIR = ROOT_DIR / "temp"
UPLOAD_DIR.mkdir(exist_ok=True)
TEMP_DIR.mkdir(exist_ok=True)

# --- MODELS ---

class User(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    email: EmailStr
    full_name: str
    user_type: str  # "admin", "institution", "verifier"
    institution_name: Optional[str] = None
    is_active: bool = True
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    full_name: str
    user_type: str
    institution_name: Optional[str] = None

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class Certificate(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    student_name: str
    roll_number: str
    certificate_id: str
    issuing_institution: str
    course_name: str
    issue_date: datetime
    grade: Optional[str] = None
    certificate_type: str  # "degree", "diploma", "certificate"
    is_valid: bool = True
    file_hash: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class CertificateCreate(BaseModel):
    student_name: str
    roll_number: str
    certificate_id: str
    issuing_institution: str
    course_name: str
    issue_date: datetime
    grade: Optional[str] = None
    certificate_type: str

class VerificationLog(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    certificate_id: Optional[str] = None
    student_name: str
    roll_number: str
    issuing_institution: str
    verification_result: str  # "authentic", "forged", "unknown"
    confidence_score: float
    extracted_text: str
    file_hash: str
    verified_by: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class BlacklistedCertificate(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    certificate_id: str
    student_name: str
    roll_number: str
    issuing_institution: str
    reason: str
    blacklisted_by: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

# --- UTILITY FUNCTIONS ---

def hash_password(password: str) -> str:
    return pwd_context.hash(password)

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.now(timezone.utc) + expires_delta
    else:
        expire = datetime.now(timezone.utc) + timedelta(minutes=15)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        token = credentials.credentials
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        email: str = payload.get("sub")
        if email is None:
            raise credentials_exception
    except jwt.PyJWTError:
        raise credentials_exception
    
    user_data = await db.users.find_one({"email": email})
    if user_data is None:
        raise credentials_exception
    return User(**user_data)

def calculate_file_hash(file_content: bytes) -> str:
    return hashlib.sha256(file_content).hexdigest()

def validate_file_type(file_path: Path) -> str:
    try:
        mime_type = magic.from_file(str(file_path), mime=True)
        allowed_types = {
            'image/jpeg': 'image',
            'image/png': 'image', 
            'image/tiff': 'image',
            'image/bmp': 'image',
            'application/pdf': 'pdf'
        }
        
        if mime_type not in allowed_types:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported file type: {mime_type}"
            )
        
        return allowed_types[mime_type]
    except Exception as e:
        raise HTTPException(
            status_code=400,
            detail=f"File validation failed: {str(e)}"
        )

async def extract_text_from_image(image_bytes: bytes) -> Dict[str, Any]:
    """Extract text using Google Vision API"""
    if not vision_client:
        raise HTTPException(status_code=500, detail="Vision API not available")
    
    try:
        image = vision.Image(content=image_bytes)
        response = vision_client.text_detection(image=image)
        
        if response.error.message:
            raise Exception(f"Vision API error: {response.error.message}")
        
        texts = response.text_annotations
        if not texts:
            return {"full_text": "", "text_blocks": [], "confidence": 0.0}
        
        full_text = texts[0].description if texts else ""
        text_blocks = [
            {
                "text": text.description,
                "vertices": [
                    {"x": vertex.x, "y": vertex.y} 
                    for vertex in text.bounding_poly.vertices
                ]
            }
            for text in texts[1:]
        ]
        
        return {
            "full_text": full_text,
            "text_blocks": text_blocks,
            "confidence": 0.85  # Mock confidence score
        }
    except Exception as e:
        logger.error(f"Text extraction failed: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Text extraction failed: {str(e)}")

async def process_certificate_file(file_path: Path) -> Dict[str, Any]:
    """Process uploaded certificate file"""
    try:
        file_type = validate_file_type(file_path)
        
        if file_type == 'pdf':
            # Convert PDF to images
            images = pdf2image.convert_from_path(str(file_path), dpi=300)
            if not images:
                raise Exception("Failed to convert PDF to images")
            
            # Process first page
            image = images[0]
            img_bytes = io.BytesIO()
            image.save(img_bytes, format='JPEG', quality=95)
            image_bytes = img_bytes.getvalue()
        else:
            # Process image directly
            with open(file_path, 'rb') as f:
                image_bytes = f.read()
        
        # Extract text
        extraction_result = await extract_text_from_image(image_bytes)
        return {
            "file_type": file_type,
            "file_hash": calculate_file_hash(image_bytes),
            **extraction_result
        }
    except Exception as e:
        logger.error(f"File processing failed: {str(e)}")
        raise HTTPException(status_code=500, detail=f"File processing failed: {str(e)}")

async def verify_certificate_authenticity(extracted_data: Dict[str, Any], file_hash: str) -> Dict[str, Any]:
    """Verify certificate against database"""
    try:
        full_text = extracted_data.get("full_text", "").lower()
        
        # Extract key information (simplified extraction)
        student_name = ""
        roll_number = ""
        certificate_id = ""
        institution = ""
        
        # Simple text parsing (in production, use more sophisticated NLP)
        lines = full_text.split('\n')
        for i, line in enumerate(lines):
            line = line.strip()
            if any(keyword in line for keyword in ['name', 'student']):
                if i + 1 < len(lines):
                    student_name = lines[i + 1].strip()
            elif any(keyword in line for keyword in ['roll', 'registration']):
                if i + 1 < len(lines):
                    roll_number = lines[i + 1].strip()
            elif any(keyword in line for keyword in ['certificate', 'cert', 'id']):
                if i + 1 < len(lines):
                    certificate_id = lines[i + 1].strip()
            elif any(keyword in line for keyword in ['university', 'college', 'institute']):
                institution = line
        
        # Check against database
        cert_query = {}
        if certificate_id:
            cert_query["certificate_id"] = {"$regex": certificate_id, "$options": "i"}
        elif student_name and roll_number:
            cert_query["$and"] = [
                {"student_name": {"$regex": student_name, "$options": "i"}},
                {"roll_number": {"$regex": roll_number, "$options": "i"}}
            ]
        
        certificate = None
        if cert_query:
            certificate = await db.certificates.find_one(cert_query)
        
        # Check blacklist
        blacklisted = await db.blacklisted_certificates.find_one({
            "$or": [
                {"certificate_id": certificate_id} if certificate_id else {},
                {"student_name": {"$regex": student_name, "$options": "i"}} if student_name else {}
            ]
        })
        
        if blacklisted:
            result = "forged"
            confidence = 0.95
            reason = f"Certificate is blacklisted: {blacklisted.get('reason', 'Unknown reason')}"
        elif certificate and certificate.get("is_valid"):
            result = "authentic"
            confidence = 0.92
            reason = "Certificate found in verified database"
        elif certificate and not certificate.get("is_valid"):
            result = "forged"
            confidence = 0.88
            reason = "Certificate marked as invalid in database"
        else:
            result = "unknown"
            confidence = 0.60
            reason = "Certificate not found in database - verification inconclusive"
        
        return {
            "verification_result": result,
            "confidence_score": confidence,
            "extracted_info": {
                "student_name": student_name,
                "roll_number": roll_number,
                "certificate_id": certificate_id,
                "institution": institution
            },
            "reason": reason,
            "database_record": certificate if certificate else None
        }
    except Exception as e:
        logger.error(f"Verification failed: {str(e)}")
        return {
            "verification_result": "error",
            "confidence_score": 0.0,
            "reason": f"Verification error: {str(e)}",
            "extracted_info": {}
        }

# --- API ROUTES ---

@api_router.post("/auth/register")
async def register_user(user_data: UserCreate):
    # Check if user exists
    existing_user = await db.users.find_one({"email": user_data.email})
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Hash password
    hashed_password = hash_password(user_data.password)
    
    # Create user
    user_dict = user_data.dict()
    user_dict.pop("password")
    user_dict["password_hash"] = hashed_password
    user = User(**user_dict)
    
    await db.users.insert_one(user.dict())
    
    return {"message": "User registered successfully", "user_id": user.id}

@api_router.post("/auth/login")
async def login_user(login_data: UserLogin):
    user_data = await db.users.find_one({"email": login_data.email})
    if not user_data or not verify_password(login_data.password, user_data.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    if not user_data.get("is_active", True):
        raise HTTPException(status_code=401, detail="Account is inactive")
    
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user_data["email"]}, expires_delta=access_token_expires
    )
    
    user = User(**user_data)
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": user
    }

@api_router.post("/certificates/verify")
async def verify_certificate(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user)
):
    """Verify certificate authenticity"""
    # Validate file
    if file.size and file.size > 10 * 1024 * 1024:  # 10MB limit
        raise HTTPException(status_code=400, detail="File size exceeds 10MB limit")
    
    temp_file = None
    try:
        # Save uploaded file temporarily
        temp_file = TEMP_DIR / f"verify_{uuid.uuid4()}_{file.filename}"
        
        async with aiofiles.open(temp_file, 'wb') as f:
            content = await file.read()
            await f.write(content)
        
        # Process certificate
        processing_result = await process_certificate_file(temp_file)
        
        # Verify authenticity
        verification_result = await verify_certificate_authenticity(
            processing_result, processing_result["file_hash"]
        )
        
        # Log verification
        log_entry = VerificationLog(
            certificate_id=verification_result["extracted_info"].get("certificate_id"),
            student_name=verification_result["extracted_info"].get("student_name", ""),
            roll_number=verification_result["extracted_info"].get("roll_number", ""),
            issuing_institution=verification_result["extracted_info"].get("institution", ""),
            verification_result=verification_result["verification_result"],
            confidence_score=verification_result["confidence_score"],
            extracted_text=processing_result["full_text"],
            file_hash=processing_result["file_hash"],
            verified_by=current_user.id
        )
        
        await db.verification_logs.insert_one(log_entry.dict())
        
        return {
            "verification_result": verification_result["verification_result"],
            "confidence_score": verification_result["confidence_score"],
            "reason": verification_result["reason"],
            "extracted_info": verification_result["extracted_info"],
            "file_info": {
                "filename": file.filename,
                "file_type": processing_result["file_type"],
                "file_hash": processing_result["file_hash"]
            },
            "verification_id": log_entry.id
        }
    
    except Exception as e:
        logger.error(f"Certificate verification failed: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))
    
    finally:
        if temp_file and temp_file.exists():
            temp_file.unlink()

@api_router.post("/certificates/bulk-upload")
async def bulk_upload_certificates(
    certificates: List[CertificateCreate],
    current_user: User = Depends(get_current_user)
):
    """Bulk upload certificates (for institutions)"""
    if current_user.user_type not in ["admin", "institution"]:
        raise HTTPException(status_code=403, detail="Not authorized for bulk upload")
    
    try:
        certificate_docs = []
        for cert_data in certificates:
            cert_dict = cert_data.dict()
            cert_dict["id"] = str(uuid.uuid4())
            cert_dict["created_at"] = datetime.now(timezone.utc)
            certificate_docs.append(cert_dict)
        
        if certificate_docs:
            await db.certificates.insert_many(certificate_docs)
        
        return {
            "message": f"Successfully uploaded {len(certificate_docs)} certificates",
            "uploaded_count": len(certificate_docs)
        }
    
    except Exception as e:
        logger.error(f"Bulk upload failed: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/dashboard/stats")
async def get_dashboard_stats(current_user: User = Depends(get_current_user)):
    """Get dashboard statistics"""
    try:
        # Verification stats
        total_verifications = await db.verification_logs.count_documents({})
        authentic_count = await db.verification_logs.count_documents({"verification_result": "authentic"})
        forged_count = await db.verification_logs.count_documents({"verification_result": "forged"})
        unknown_count = await db.verification_logs.count_documents({"verification_result": "unknown"})
        
        # Certificate stats
        total_certificates = await db.certificates.count_documents({})
        blacklisted_count = await db.blacklisted_certificates.count_documents({})
        
        # Recent verifications
        recent_verifications = await db.verification_logs.find().sort("created_at", -1).limit(10).to_list(10)
        
        return {
            "verification_stats": {
                "total_verifications": total_verifications,
                "authentic_count": authentic_count,
                "forged_count": forged_count,
                "unknown_count": unknown_count
            },
            "certificate_stats": {
                "total_certificates": total_certificates,
                "blacklisted_count": blacklisted_count
            },
            "recent_verifications": [VerificationLog(**log) for log in recent_verifications]
        }
    
    except Exception as e:
        logger.error(f"Dashboard stats failed: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/blacklist")
async def get_blacklisted_certificates(current_user: User = Depends(get_current_user)):
    """Get blacklisted certificates"""
    if current_user.user_type not in ["admin"]:
        raise HTTPException(status_code=403, detail="Admin access required")
    
    blacklisted = await db.blacklisted_certificates.find().sort("created_at", -1).to_list(100)
    return [BlacklistedCertificate(**cert) for cert in blacklisted]

@api_router.post("/blacklist")
async def add_to_blacklist(
    certificate_id: str = Form(...),
    student_name: str = Form(...),
    roll_number: str = Form(...),
    issuing_institution: str = Form(...),
    reason: str = Form(...),
    current_user: User = Depends(get_current_user)
):
    """Add certificate to blacklist"""
    if current_user.user_type not in ["admin"]:
        raise HTTPException(status_code=403, detail="Admin access required")
    
    blacklist_entry = BlacklistedCertificate(
        certificate_id=certificate_id,
        student_name=student_name,
        roll_number=roll_number,
        issuing_institution=issuing_institution,
        reason=reason,
        blacklisted_by=current_user.id
    )
    
    await db.blacklisted_certificates.insert_one(blacklist_entry.dict())
    
    return {"message": "Certificate added to blacklist", "blacklist_id": blacklist_entry.id}

# Health check endpoint
@api_router.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.now(timezone.utc)}

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
async def startup_event():
    """Create sample data on startup"""
    try:
        # Create admin user if not exists
        admin_exists = await db.users.find_one({"email": "admin@jharkhand.gov.in"})
        if not admin_exists:
            admin_user = User(
                email="admin@jharkhand.gov.in",
                full_name="System Administrator",
                user_type="admin"
            )
            admin_dict = admin_user.dict()
            admin_dict["password_hash"] = hash_password("admin123")
            await db.users.insert_one(admin_dict)
            logger.info("Created admin user: admin@jharkhand.gov.in / admin123")
        
        # Create sample institution user
        inst_exists = await db.users.find_one({"email": "ranchi.university@jharkhand.gov.in"})
        if not inst_exists:
            inst_user = User(
                email="ranchi.university@jharkhand.gov.in",
                full_name="Ranchi University Admin",
                user_type="institution",
                institution_name="Ranchi University"
            )
            inst_dict = inst_user.dict()
            inst_dict["password_hash"] = hash_password("ranchi123")
            await db.users.insert_one(inst_dict)
            logger.info("Created institution user: ranchi.university@jharkhand.gov.in / ranchi123")
        
        # Create sample certificates
        cert_count = await db.certificates.count_documents({})
        if cert_count == 0:
            sample_certificates = [
                Certificate(
                    student_name="Rahul Kumar Singh",
                    roll_number="RU2021001",
                    certificate_id="RU-BSC-2024-001",
                    issuing_institution="Ranchi University",
                    course_name="Bachelor of Science (Computer Science)",
                    issue_date=datetime(2024, 6, 15),
                    grade="First Class",
                    certificate_type="degree"
                ),
                Certificate(
                    student_name="Priya Sharma",
                    roll_number="RU2021002", 
                    certificate_id="RU-BCA-2024-002",
                    issuing_institution="Ranchi University",
                    course_name="Bachelor of Computer Applications",
                    issue_date=datetime(2024, 6, 20),
                    grade="Second Class",
                    certificate_type="degree"
                ),
                Certificate(
                    student_name="Amit Kumar",
                    roll_number="JMI2020015",
                    certificate_id="JMI-ENG-2024-015",
                    issuing_institution="Jharkhand Institute of Technology",
                    course_name="Diploma in Engineering",
                    issue_date=datetime(2024, 7, 10),
                    grade="First Class",
                    certificate_type="diploma"
                )
            ]
            
            await db.certificates.insert_many([cert.dict() for cert in sample_certificates])
            logger.info(f"Created {len(sample_certificates)} sample certificates")
        
        logger.info("Application startup completed successfully")
        
    except Exception as e:
        logger.error(f"Startup error: {str(e)}")

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()