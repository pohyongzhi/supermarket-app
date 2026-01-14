import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Optional, List
from uuid import uuid4

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, status, Response, Request
from pymongo import MongoClient, DESCENDING
from pydantic import BaseModel, Field, field_validator, ConfigDict

load_dotenv()


# --- MongoDB Setup ---
client = MongoClient(
    os.environ.get("MONGODB_URL", "mongodb://localhost:27017/orders_db")
)
db = client["orders"]
orders_collection = db["orders"]


def create_indexes():
    """Create database indexes - called on app startup"""
    try:
        orders_collection.create_index("orderId", unique=True)
        orders_collection.create_index("userId")
        orders_collection.create_index("status")
        orders_collection.create_index([("createdAt", DESCENDING)])
    except Exception:
        # Ignore errors in test environment (mongomock doesn't fully support
        # indexes)
        pass


# --- Status Transition Logic ---
VALID_TRANSITIONS = {
    "pending_payment": [
        "confirmed",
        "cancelled",
    ],  # NEW: can move to confirmed after payment or be cancelled
    "pending": ["confirmed", "cancelled"],
    "confirmed": ["cancelled"],
    "cancelled": [],  # Terminal state
}

VALID_STATUSES = ["pending_payment", "pending", "confirmed", "cancelled"]


# --- Pydantic Models ---
class OrderItem(BaseModel):
    itemId: int = Field(..., description="Item ID")
    itemName: str = Field(..., description="Item name")
    quantity: int = Field(..., gt=0, description="Quantity ordered")
    price: float = Field(..., gt=0, description="Price per item")

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "itemId": 1,
                "itemName": "Coca Cola",
                "quantity": 2,
                "price": 2.50,
            }
        }
    )


class OrderCreate(BaseModel):
    userId: str = Field(..., description="User ID")
    items: List[OrderItem] = Field(
        ..., min_length=1, description="List of items in the order"
    )
    totalAmount: float = Field(..., gt=0, description="Total order amount")
    paymentId: Optional[str] = Field(
        None, description="Payment ID if payment already created"
    )

    @field_validator("items")
    @classmethod
    def validate_items_not_empty(cls, v):
        if not v or len(v) == 0:
            raise ValueError("Items list cannot be empty")
        return v

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "userId": "user123",
                "items": [
                    {"itemId": 1, "itemName": "Coca Cola", "quantity": 2, "price": 2.50}
                ],
                "totalAmount": 5.00,
            }
        }
    )


class Order(BaseModel):
    orderId: str = Field(..., description="Unique order ID")
    userId: str = Field(..., description="User ID")
    items: List[OrderItem] = Field(..., description="List of items in the order")
    totalAmount: float = Field(..., description="Total order amount")
    status: str = Field(..., description="Order status")
    paymentId: Optional[str] = Field(None, description="Payment ID")
    createdAt: datetime = Field(..., description="Order creation timestamp")
    updatedAt: datetime = Field(..., description="Order last update timestamp")

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "orderId": "550e8400-e29b-41d4-a716-446655440000",
                "userId": "user123",
                "items": [
                    {"itemId": 1, "itemName": "Coca Cola", "quantity": 2, "price": 2.50}
                ],
                "totalAmount": 5.00,
                "status": "pending",
                "paymentId": None,
                "createdAt": "2024-01-01T12:00:00",
                "updatedAt": "2024-01-01T12:00:00",
            }
        }
    )


class OrderStatusUpdate(BaseModel):
    status: str = Field(..., description="New status")

    @field_validator("status")
    @classmethod
    def validate_status(cls, v):
        if v not in VALID_STATUSES:
            raise ValueError(f'Status must be one of: {", ".join(VALID_STATUSES)}')
        return v

    model_config = ConfigDict(json_schema_extra={"example": {"status": "confirmed"}})


class OrderPaymentUpdate(BaseModel):
    paymentId: str = Field(
        ..., min_length=1, description="Payment ID to associate with order"
    )

    model_config = ConfigDict(
        json_schema_extra={"example": {"paymentId": "pay_1234567890"}}
    )


class OrderListResponse(BaseModel):
    orders: List[Order]
    total: int
    skip: int
    limit: int


# --- Helper Functions ---
def order_doc_to_model(doc: dict) -> Order:
    """Convert MongoDB document to Order model"""
    if doc is None:
        return None
    doc.pop("_id", None)  # Remove MongoDB _id field
    return Order(**doc)


def validate_status_transition(current_status: str, new_status: str) -> bool:
    """Validate if status transition is allowed"""
    if current_status == new_status:
        return True
    return new_status in VALID_TRANSITIONS.get(current_status, [])


# --- FastAPI App ---
@asynccontextmanager
async def lifespan(app: FastAPI):
    """Lifespan event handler for startup and shutdown"""
    # Startup: Initialize database indexes
    create_indexes()
    yield
    # Shutdown: cleanup if needed


app = FastAPI(title="Order Service", version="1.0.0", lifespan=lifespan)


@app.get("/")
def root():
    return {"service": "order-service", "status": "running", "version": "1.0.0"}


@app.get("/health")
def health():
    return {
        "status": "healthy",
        "service": "order-service",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


# --- CREATE ORDER ---
@app.post("/orders", status_code=status.HTTP_201_CREATED)
def create_order(order_data: OrderCreate):
    """Create a new order"""
    try:
        # Generate unique order ID
        order_id = str(uuid4())

        # Create order document
        now = datetime.now(timezone.utc)
        order_doc = {
            "orderId": order_id,
            "userId": order_data.userId,
            "items": [item.model_dump() for item in order_data.items],
            "totalAmount": order_data.totalAmount,
            "status": "pending",
            "paymentId": order_data.paymentId,
            "createdAt": now,
            "updatedAt": now,
        }

        # Insert into MongoDB
        orders_collection.insert_one(order_doc)

        # Return response
        order = order_doc_to_model(order_doc)
        return {"success": True, "message": "Order created successfully", "data": order}
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to create order: {str(e)}",
        )


# --- GET ORDER BY ID ---
@app.get("/orders/{orderId}")
def get_order(orderId: str):
    """Get order by ID"""
    order_doc = orders_collection.find_one({"orderId": orderId})

    if order_doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=f"Order {orderId} not found"
        )

    order = order_doc_to_model(order_doc)
    return {"success": True, "data": order}


# --- GET USER ORDERS ---
@app.get("/orders/user/{userId}")
def get_user_orders(userId: str):
    """Get all orders for a user."""
    total = orders_collection.count_documents({"userId": userId})
    cursor = orders_collection.find({"userId": userId}).sort("createdAt", DESCENDING)

    orders = [order_doc_to_model(doc) for doc in cursor]

    return {"orders": orders, "total": total}


# --- UPDATE ORDER PAYMENT ID ---
@app.patch("/orders/{orderId}/payment")
def update_order_payment(orderId: str, payment_update: OrderPaymentUpdate):
    order_doc = orders_collection.find_one({"orderId": orderId})

    if order_doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=f"Order {orderId} not found"
        )

    now = datetime.now(timezone.utc)
    result = orders_collection.find_one_and_update(
        {"orderId": orderId},
        {"$set": {"paymentId": payment_update.paymentId, "updatedAt": now}},
        return_document=True,
    )

    order = order_doc_to_model(result)
    return {"success": True, "message": "Order payment ID updated", "data": order}


# --- UPDATE ORDER STATUS ---
@app.patch("/orders/{orderId}/status")
def update_order_status(orderId: str, status_update: OrderStatusUpdate):
    """Update order status with validation"""
    # Find the order
    order_doc = orders_collection.find_one({"orderId": orderId})

    if order_doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=f"Order {orderId} not found"
        )

    current_status = order_doc["status"]
    new_status = status_update.status

    # Validate status transition
    if not validate_status_transition(current_status, new_status):
        valid_transitions = VALID_TRANSITIONS.get(current_status, [])
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid status transition from '{current_status}' to '{new_status}'. "
            f"Valid transitions: {valid_transitions}",
        )

    # Update the order
    now = datetime.now(timezone.utc)
    result = orders_collection.find_one_and_update(
        {"orderId": orderId},
        {"$set": {"status": new_status, "updatedAt": now}},
        return_document=True,
    )

    order = order_doc_to_model(result)
    return {
        "success": True,
        "message": f"Order status updated to '{new_status}'",
        "data": order,
    }


# --- DELETE ALL ORDERS (Development endpoint) ---
@app.delete("/orders")
def delete_all_orders():
    """Delete all orders - convenience endpoint for development/testing"""
    result = orders_collection.delete_many({})
    return {"success": True, "message": f"Deleted {result.deleted_count} order(s)"}


# --- Error Handlers ---
@app.exception_handler(ValueError)
async def value_error_handler(request: Request, exc: ValueError):
    return Response(status_code=status.HTTP_400_BAD_REQUEST, content=str(exc))


# --- Development Endpoints ---
@app.delete("/dev/clear")
def clear_all_orders():
    """Clear all orders (development only)"""
    if os.getenv("NODE_ENV") == "production":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This endpoint is only available in development",
        )

    result = orders_collection.delete_many({})
    return {
        "success": True,
        "message": "All orders cleared",
        "deletedCount": result.deleted_count,
    }
