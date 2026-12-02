from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession
from datetime import timedelta
from typing import Any
from pydantic import BaseModel
from database import get_db
from services.auth_service import AuthService
from core.security import create_access_token
from core.config import settings
from core.logging import logger

router = APIRouter()
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="token")


class Token(BaseModel):
    access_token: str
    token_type: str


class UserCreate(BaseModel):
    email: str
    password: str
    name: str
    role: str = "annotator"


@router.post("/token", response_model=Token)
async def login_for_access_token(
    form_data: OAuth2PasswordRequestForm = Depends(), db: AsyncSession = Depends(get_db)
) -> Any:
    try:
        auth_service = AuthService(db)
        user = await auth_service.authenticate_user(
            form_data.username, form_data.password
        )
        if not user:
            logger.bind(event="auth.login.failed").warning("Authentication failed")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Incorrect email or password",
            )

        logger.bind(event="auth.login.succeeded").info("Authentication succeeded")
        access_token = create_access_token(data={"sub": user.email})
        return {"access_token": access_token, "token_type": "bearer"}

    except HTTPException:
        raise
    except Exception:
        logger.exception("Login processing failed")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Login failed",
        )


@router.post("/signup", response_model=Token)
async def create_user(user_in: UserCreate, db: AsyncSession = Depends(get_db)) -> Any:
    auth_service = AuthService(db)
    user = await auth_service.create_user(
        email=user_in.email,
        password=user_in.password,
        name=user_in.name,
        role=user_in.role,
    )

    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user.email}, expires_delta=access_token_expires
    )
    return {"access_token": access_token, "token_type": "bearer"}
