from fastapi import FastAPI, APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, EmailStr, Field
from typing import List, Optional
from datetime import datetime, timedelta, timezone
import uuid

from jose import jwt, JWTError
from passlib.context import CryptContext


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

# Configuration
MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
JWT_SECRET_KEY = os.environ["JWT_SECRET_KEY"]
JWT_ALGORITHM = os.environ.get("JWT_ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.environ.get("ACCESS_TOKEN_EXPIRE_MINUTES", "43200"))

# MongoDB
client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

# Security utilities
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)


def create_access_token(subject: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {"sub": subject, "exp": expire}
    return jwt.encode(payload, JWT_SECRET_KEY, algorithm=JWT_ALGORITHM)


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


# App + Router
app = FastAPI(title="ZenFocus API")
api_router = APIRouter(prefix="/api")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)


# ============ MODELS ============
class SignupRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    full_name: Optional[str] = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict


class UserPublic(BaseModel):
    id: str
    email: EmailStr
    full_name: Optional[str] = None


class TaskCreate(BaseModel):
    title: str
    notes: Optional[str] = None


class TaskUpdate(BaseModel):
    title: Optional[str] = None
    notes: Optional[str] = None
    completed: Optional[bool] = None


class Task(BaseModel):
    id: str
    user_id: str
    title: str
    notes: Optional[str] = None
    completed: bool = False
    created_at: str
    completed_at: Optional[str] = None


class SessionCreate(BaseModel):
    duration_minutes: int = Field(gt=0)
    session_type: str = "focus"  # focus | short_break | long_break
    task_id: Optional[str] = None
    completed: bool = True


class FocusSession(BaseModel):
    id: str
    user_id: str
    duration_minutes: int
    session_type: str
    task_id: Optional[str] = None
    completed: bool
    created_at: str


class BlockedAppCreate(BaseModel):
    name: str
    icon_key: Optional[str] = None  # ig, yt, tiktok, fb, x, snap, reddit, custom
    blocked: bool = True


class BlockedAppUpdate(BaseModel):
    blocked: Optional[bool] = None
    name: Optional[str] = None


class BlockedApp(BaseModel):
    id: str
    user_id: str
    name: str
    icon_key: Optional[str] = None
    blocked: bool = True


class Settings(BaseModel):
    focus_minutes: int = 25
    short_break_minutes: int = 5
    long_break_minutes: int = 15
    sessions_before_long_break: int = 4
    deep_focus_mode: bool = False
    strict_mode: bool = False


class SettingsUpdate(BaseModel):
    focus_minutes: Optional[int] = None
    short_break_minutes: Optional[int] = None
    long_break_minutes: Optional[int] = None
    sessions_before_long_break: Optional[int] = None
    deep_focus_mode: Optional[bool] = None
    strict_mode: Optional[bool] = None


# ============ PET MODELS ============
class Pet(BaseModel):
    name: str = "Buddy"
    xp: int = 0
    tokens: int = 0
    accessory: str = "headphones"
    color: str = "mint"
    last_fed_at: Optional[str] = None
    last_focus_at: Optional[str] = None
    created_at: str


class PetUpdate(BaseModel):
    name: Optional[str] = None
    accessory: Optional[str] = None
    color: Optional[str] = None


# ============ AUTH HELPERS ============
async def get_current_user(token: Optional[str] = Depends(oauth2_scheme)) -> dict:
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET_KEY, algorithms=[JWT_ALGORITHM])
        user_id = payload.get("sub")
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid token payload")
    user = await db.users.find_one({"id": user_id}, {"_id": 0, "hashed_password": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


DEFAULT_BLOCKED_APPS = [
    {"name": "Instagram", "icon_key": "instagram"},
    {"name": "YouTube", "icon_key": "youtube"},
    {"name": "TikTok", "icon_key": "tiktok"},
    {"name": "Facebook", "icon_key": "facebook"},
    {"name": "Twitter / X", "icon_key": "x"},
    {"name": "Snapchat", "icon_key": "snapchat"},
    {"name": "Reddit", "icon_key": "reddit"},
]


async def seed_user_defaults(user_id: str):
    # default settings
    await db.settings.insert_one({
        "user_id": user_id,
        "focus_minutes": 25,
        "short_break_minutes": 5,
        "long_break_minutes": 15,
        "sessions_before_long_break": 4,
        "deep_focus_mode": False,
        "strict_mode": False,
    })
    # default blocked apps
    docs = [
        {
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "name": a["name"],
            "icon_key": a["icon_key"],
            "blocked": True,
        }
        for a in DEFAULT_BLOCKED_APPS
    ]
    if docs:
        await db.blocked_apps.insert_many(docs)


# ============ AUTH ROUTES ============
@api_router.get("/")
async def root():
    return {"message": "ZenFocus API"}


@api_router.post("/auth/signup", response_model=TokenResponse, status_code=201)
async def signup(payload: SignupRequest):
    email = payload.email.lower().strip()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    user_id = str(uuid.uuid4())
    user_doc = {
        "id": user_id,
        "email": email,
        "full_name": payload.full_name,
        "hashed_password": hash_password(payload.password),
        "created_at": now_iso(),
    }
    await db.users.insert_one(user_doc)
    await seed_user_defaults(user_id)

    token = create_access_token(user_id)
    return TokenResponse(
        access_token=token,
        user={"id": user_id, "email": email, "full_name": payload.full_name},
    )


@api_router.post("/auth/login", response_model=TokenResponse)
async def login(payload: LoginRequest):
    email = payload.email.lower().strip()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(payload.password, user["hashed_password"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_access_token(user["id"])
    return TokenResponse(
        access_token=token,
        user={"id": user["id"], "email": user["email"], "full_name": user.get("full_name")},
    )


@api_router.get("/auth/me", response_model=UserPublic)
async def me(current_user: dict = Depends(get_current_user)):
    return UserPublic(
        id=current_user["id"],
        email=current_user["email"],
        full_name=current_user.get("full_name"),
    )


# ============ TASKS ============
@api_router.get("/tasks", response_model=List[Task])
async def list_tasks(current_user: dict = Depends(get_current_user)):
    cursor = db.tasks.find({"user_id": current_user["id"]}, {"_id": 0}).sort("created_at", -1)
    return await cursor.to_list(500)


@api_router.post("/tasks", response_model=Task, status_code=201)
async def create_task(payload: TaskCreate, current_user: dict = Depends(get_current_user)):
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": current_user["id"],
        "title": payload.title,
        "notes": payload.notes,
        "completed": False,
        "created_at": now_iso(),
        "completed_at": None,
    }
    await db.tasks.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api_router.patch("/tasks/{task_id}", response_model=Task)
async def update_task(task_id: str, payload: TaskUpdate, current_user: dict = Depends(get_current_user)):
    update = {k: v for k, v in payload.dict().items() if v is not None}
    if "completed" in update:
        update["completed_at"] = now_iso() if update["completed"] else None
    if not update:
        raise HTTPException(status_code=400, detail="Nothing to update")
    res = await db.tasks.find_one_and_update(
        {"id": task_id, "user_id": current_user["id"]},
        {"$set": update},
        return_document=True,
    )
    if not res:
        raise HTTPException(status_code=404, detail="Task not found")
    res.pop("_id", None)
    return res


@api_router.delete("/tasks/{task_id}")
async def delete_task(task_id: str, current_user: dict = Depends(get_current_user)):
    res = await db.tasks.delete_one({"id": task_id, "user_id": current_user["id"]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Task not found")
    return {"ok": True}


# ============ FOCUS SESSIONS ============
@api_router.get("/sessions", response_model=List[FocusSession])
async def list_sessions(current_user: dict = Depends(get_current_user)):
    cursor = db.sessions.find({"user_id": current_user["id"]}, {"_id": 0}).sort("created_at", -1).limit(500)
    return await cursor.to_list(500)


@api_router.post("/sessions", response_model=FocusSession, status_code=201)
async def create_session(payload: SessionCreate, current_user: dict = Depends(get_current_user)):
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": current_user["id"],
        "duration_minutes": payload.duration_minutes,
        "session_type": payload.session_type,
        "task_id": payload.task_id,
        "completed": payload.completed,
        "created_at": now_iso(),
    }
    await db.sessions.insert_one(doc)
    doc.pop("_id", None)

    # Reward the pet for completed focus sessions
    if payload.session_type == "focus" and payload.completed:
        await _ensure_pet(current_user["id"])
        await db.pets.update_one(
            {"user_id": current_user["id"]},
            {
                "$inc": {"xp": payload.duration_minutes, "tokens": 1},
                "$set": {"last_focus_at": now_iso()},
            },
        )

    return doc


@api_router.get("/sessions/stats")
async def session_stats(current_user: dict = Depends(get_current_user)):
    cursor = db.sessions.find(
        {"user_id": current_user["id"], "session_type": "focus", "completed": True},
        {"_id": 0, "duration_minutes": 1, "created_at": 1},
    )
    sessions = await cursor.to_list(2000)
    total_minutes = sum(s["duration_minutes"] for s in sessions)
    total_sessions = len(sessions)

    # bucket by date (UTC)
    by_day: dict = {}
    for s in sessions:
        d = s["created_at"][:10]
        by_day[d] = by_day.get(d, 0) + s["duration_minutes"]

    # streak: consecutive days ending today
    today = datetime.now(timezone.utc).date()
    streak = 0
    for i in range(0, 365):
        d = (today - timedelta(days=i)).isoformat()
        if by_day.get(d, 0) > 0:
            streak += 1
        else:
            if i == 0:
                # if no focus today, streak counts from yesterday only if we haven't broken
                continue
            break

    # last 7 days
    last_7 = []
    for i in range(6, -1, -1):
        d = (today - timedelta(days=i)).isoformat()
        last_7.append({"date": d, "minutes": by_day.get(d, 0)})

    return {
        "total_minutes": total_minutes,
        "total_sessions": total_sessions,
        "streak_days": streak,
        "last_7_days": last_7,
    }


# ============ BLOCKED APPS ============
@api_router.get("/blocked-apps", response_model=List[BlockedApp])
async def list_blocked_apps(current_user: dict = Depends(get_current_user)):
    cursor = db.blocked_apps.find({"user_id": current_user["id"]}, {"_id": 0})
    return await cursor.to_list(200)


@api_router.post("/blocked-apps", response_model=BlockedApp, status_code=201)
async def add_blocked_app(payload: BlockedAppCreate, current_user: dict = Depends(get_current_user)):
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": current_user["id"],
        "name": payload.name,
        "icon_key": payload.icon_key or "custom",
        "blocked": payload.blocked,
    }
    await db.blocked_apps.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api_router.patch("/blocked-apps/{app_id}", response_model=BlockedApp)
async def update_blocked_app(app_id: str, payload: BlockedAppUpdate, current_user: dict = Depends(get_current_user)):
    update = {k: v for k, v in payload.dict().items() if v is not None}
    if not update:
        raise HTTPException(status_code=400, detail="Nothing to update")
    res = await db.blocked_apps.find_one_and_update(
        {"id": app_id, "user_id": current_user["id"]},
        {"$set": update},
        return_document=True,
    )
    if not res:
        raise HTTPException(status_code=404, detail="App not found")
    res.pop("_id", None)
    return res


@api_router.delete("/blocked-apps/{app_id}")
async def delete_blocked_app(app_id: str, current_user: dict = Depends(get_current_user)):
    res = await db.blocked_apps.delete_one({"id": app_id, "user_id": current_user["id"]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="App not found")
    return {"ok": True}


# ============ PET ============
async def _ensure_pet(user_id: str) -> dict:
    existing = await db.pets.find_one({"user_id": user_id}, {"_id": 0})
    if existing:
        # Migrate legacy "mint" coat to "pink"
        if existing.get("color") == "mint":
            await db.pets.update_one({"user_id": user_id}, {"$set": {"color": "pink"}})
            existing["color"] = "pink"
        return existing
    doc = {
        "user_id": user_id,
        "name": "Buddy",
        "xp": 0,
        "tokens": 0,
        "accessory": "headphones",
        "color": "pink",
        "last_fed_at": None,
        "last_focus_at": None,
        "created_at": now_iso(),
    }
    await db.pets.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api_router.get("/pet", response_model=Pet)
async def get_pet(current_user: dict = Depends(get_current_user)):
    pet = await _ensure_pet(current_user["id"])
    pet.pop("user_id", None)
    return Pet(**pet)


@api_router.post("/pet/feed", response_model=Pet)
async def feed_pet(current_user: dict = Depends(get_current_user)):
    pet = await _ensure_pet(current_user["id"])
    if (pet.get("tokens") or 0) <= 0:
        raise HTTPException(
            status_code=400,
            detail="No treats yet. Finish a focus session to earn one.",
        )
    res = await db.pets.find_one_and_update(
        {"user_id": current_user["id"]},
        {"$inc": {"tokens": -1, "xp": 5}, "$set": {"last_fed_at": now_iso()}},
        return_document=True,
    )
    res.pop("_id", None)
    res.pop("user_id", None)
    return Pet(**res)


@api_router.patch("/pet", response_model=Pet)
async def update_pet(payload: PetUpdate, current_user: dict = Depends(get_current_user)):
    update = {k: v for k, v in payload.dict().items() if v is not None}
    if "name" in update:
        update["name"] = (update["name"] or "").strip()[:24] or "Buddy"
    if "color" in update and update["color"] not in {"pink", "lavender", "peach"}:
        raise HTTPException(status_code=400, detail="Invalid color")
    if "accessory" in update and update["accessory"] not in {"headphones", "glasses", "crown", "none"}:
        raise HTTPException(status_code=400, detail="Invalid accessory")
    if not update:
        return await get_pet(current_user)
    await _ensure_pet(current_user["id"])
    res = await db.pets.find_one_and_update(
        {"user_id": current_user["id"]},
        {"$set": update},
        return_document=True,
    )
    res.pop("_id", None)
    res.pop("user_id", None)
    return Pet(**res)


# ============ SETTINGS ============
@api_router.get("/settings", response_model=Settings)
async def get_settings(current_user: dict = Depends(get_current_user)):
    s = await db.settings.find_one({"user_id": current_user["id"]}, {"_id": 0, "user_id": 0})
    if not s:
        defaults = Settings().dict()
        await db.settings.insert_one({**defaults, "user_id": current_user["id"]})
        return Settings(**defaults)
    return Settings(**s)


@api_router.put("/settings", response_model=Settings)
async def update_settings(payload: SettingsUpdate, current_user: dict = Depends(get_current_user)):
    update = {k: v for k, v in payload.dict().items() if v is not None}
    if not update:
        existing = await db.settings.find_one({"user_id": current_user["id"]}, {"_id": 0, "user_id": 0})
        return Settings(**(existing or Settings().dict()))
    await db.settings.update_one(
        {"user_id": current_user["id"]},
        {"$set": update},
        upsert=True,
    )
    s = await db.settings.find_one({"user_id": current_user["id"]}, {"_id": 0, "user_id": 0})
    return Settings(**s)


# Include router
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)


@app.on_event("startup")
async def on_startup():
    try:
        await db.users.create_index("email", unique=True)
        await db.users.create_index("id", unique=True)
        await db.tasks.create_index("user_id")
        await db.sessions.create_index("user_id")
        await db.blocked_apps.create_index("user_id")
        await db.settings.create_index("user_id", unique=True)
    except Exception as e:
        logger.warning("Index init: %s", e)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
