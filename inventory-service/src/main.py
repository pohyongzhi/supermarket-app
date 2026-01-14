"""Inventory Service"""
import os
from dotenv import load_dotenv
from typing import Optional, List
from urllib.parse import urlparse, unquote

from fastapi import FastAPI, HTTPException, status
from fastapi import Request, UploadFile, Form, File
from pymongo import MongoClient
from pydantic import BaseModel, Field, field_validator
import pika
import json

from minio import Minio

load_dotenv()

# --- RabbitMQ Setup ---
RABBITMQ_HOST = os.getenv("RABBITMQ_HOST", "rabbitmq-service")
RABBITMQ_USER = os.getenv("RABBITMQ_USER", "admin")
RABBITMQ_PASS = os.getenv("RABBITMQ_PASS", "password")
EXCHANGE_NAME = os.getenv("EXCHANGE_NAME", "supermarket_exchange")


def get_rabbitmq_connection():
    """Get RabbitMQ connection and channel"""
    try:
        credentials = pika.PlainCredentials(RABBITMQ_USER, RABBITMQ_PASS)
        parameters = pika.ConnectionParameters(
            host=RABBITMQ_HOST,
            credentials=credentials,
            heartbeat=600,
            blocked_connection_timeout=300,
        )
        connection = pika.BlockingConnection(parameters)
        channel = connection.channel()
        channel.exchange_declare(
            exchange=EXCHANGE_NAME, exchange_type="topic", durable=True
        )
        return connection, channel
    except Exception as e:
        print(f"Failed to connect to RabbitMQ: {e}")
        return None, None


def publish_to_rabbitmq(routing_key: str, message: dict):
    """Publish message to RabbitMQ exchange"""
    try:
        connection, channel = get_rabbitmq_connection()
        if channel:
            channel.basic_publish(
                exchange=EXCHANGE_NAME,
                routing_key=routing_key,
                body=json.dumps(message),
                properties=pika.BasicProperties(
                    delivery_mode=2,  # make message persistent
                ),
            )
            print(f"Published message to {routing_key}: {message}")
            connection.close()
        else:
            print("Could not publish message - no RabbitMQ connection")
    except Exception as e:
        print(f"Error publishing to RabbitMQ: {e}")


# --- MongoDB Setup ---
client = MongoClient(os.environ["MONGODB_URL"])
db = client["inventory"]
items_collection = db["items"]
counters_collection = db["counters"]

# --- MinIO Setup ---
minio_client = Minio(
    endpoint=os.environ["MINIO_ENDPOINT"].replace("http://", ""),
    access_key=os.environ["MINIO_ACCESS_KEY"],
    secret_key=os.environ["MINIO_SECRET_KEY"],
    secure=False
)

# ensure bucket exists
MINIO_BUCKET_NAME = os.environ["MINIO_BUCKET"]
found = minio_client.bucket_exists(MINIO_BUCKET_NAME)
if not found:
    minio_client.make_bucket(MINIO_BUCKET_NAME)

# --- Model ---


class Item(BaseModel):
    """Represents an item in the inventory."""
    itemId: Optional[int] = Field(default=None)  # Auto-increment
    itemName: str = Field(..., description="Name of the item")
    quantity: int = Field(..., ge=0, description="Available stock")  # No neg
    reserve: int = Field(0, ge=0, description="Reserved qty")  # No negative
    price: float = Field(..., gt=0, description="Unit price")
    imageUrl: Optional[str] = Field(None, description="Image URL")

    @field_validator("price")
    @classmethod
    def round_price(cls, v):
        """round price to 2 decimals"""
        return round(v, 2)

    class Config:
        allow_mutation = True
        orm_mode = True
        json_schema_extra = {
            "example": {
                "itemName": "Coca Cola",
                "quantity": 100,
                "reserve": 10,
                "price": 2.50,
                "imageUrl": "https://example.com/image.png",
            }
        }


class ItemCollection(BaseModel):
    """Represents a collection of inventory items."""
    items: List[Item]


class ReserveItem(BaseModel):
    """Represents an item and quantity to reserve."""
    itemId: int = Field(..., description="Item ID to reserve")
    quantity: int = Field(..., gt=0, description="Quantity to reserve")


class ReserveRequest(BaseModel):
    """Request body for reserving multiple items."""
    items: List[ReserveItem] = Field(
        ..., description="List of items to reserve"
    )
    orderId: Optional[str] = Field(
        None, description="Optional order ID for tracking"
    )


class ReserveResponse(BaseModel):
    """Response for successful reservation of items."""
    success: bool
    message: str
    reservedItems: List[dict]
    orderId: Optional[str] = None


class ReleaseRequest(BaseModel):
    """Request body for releasing reserved items."""
    items: List[ReserveItem] = Field(
        ..., description="List of items to release"
    )
    orderId: Optional[str] = Field(
        None, description="Optional order ID for tracking"
    )


class CommitRequest(BaseModel):
    items: List[ReserveItem] = Field(
        ..., description="List of items to commit"
    )
    orderId: Optional[str] = Field(
        None, description="Optional order ID for tracking"
    )


class ReturnRequest(BaseModel):
    items: List[ReserveItem] = Field(
        ..., description="List of items to return"
    )
    orderId: Optional[str] = Field(
        None, description="Optional order ID for tracking"
    )


class ErrorResponse(BaseModel):
    """Standard error response for API endpoints."""
    success: bool = False
    message: str
    details: Optional[dict] = None


# --- Helper Function ---
def get_next_item_id():
    """
    Retrieve and increment the next available item ID counter from MongoDB.

    This function uses an atomic find-and-update operation to ensure that
    each item receives a unique, auto-incrementing ID.

    Returns:
        int: The next sequential item ID.
    """
    counter = counters_collection.find_one_and_update(
        {"_id": "itemId"},
        {"$inc": {"seq": 1}},
        upsert=True,
        return_document=True,
    )
    return counter["seq"]


def upload_image_to_minio(id: int, image: Optional[UploadFile]):
    """Upload an image to MinIO and return its presigned URL."""
    if not image:
        return None

    object_name = f"{id}_{image.filename}"
    minio_client.put_object(
        bucket_name=MINIO_BUCKET_NAME,
        object_name=object_name,
        data=image.file,
        length=-1,
        part_size=10 * 1024 * 1024,
        content_type=image.content_type
    )

    # Return uploaded image url
    return minio_client.presigned_get_object(MINIO_BUCKET_NAME, object_name)


def delete_image_to_minio(image_url: str):
    """
    Deletes an image from the MinIO bucket.
    Extract the object name from the URL.
    """
    try:
        # Determine the object name
        parsed = urlparse(image_url)
        object_name = unquote(parsed.split("/")[-1])

        # Remove object from MinIO
        minio_client.remove_object(
            bucket_name=MINIO_BUCKET_NAME,
            object_name=object_name,
        )
        print(f"✅ Deleted old image: {object_name}")

    except Exception as e:
        print(f"⚠️ Warning: Failed to delete image from MinIO: {str(e)}")


# --- FastAPI app ---
app = FastAPI()


@app.get("/")
def root():
    """Root endpoint to verify the service is running."""
    return {
        "service": "inventory-service",
        "status": "running",
        "version": "1.0.0",
    }


@app.get("/health")
def health(request: Request):
    """Health check endpoint to verify API readiness."""
    from datetime import datetime

    return {
        "status": "healthy",
        "service": "inventory-service",
        "timestamp": datetime.utcnow().isoformat() + "Z",
    }


# --- CREATE ---
@app.post("/items", status_code=status.HTTP_201_CREATED, response_model=Item)
def create_item(
    item_name: str = Form(...),
    quantity: int = Form(...),
    reserve: int = Form(0),
    price: float = Form(0),
    image: UploadFile = File(None)
):
    """
    Create a new item record in the inventory.
    The image is uploaded to MinIO, and the item is stored in MongoDB with an
    auto-incremented item ID.
    """
    try:
        # Get auto-incremented itemId
        item_id = get_next_item_id()

        # Build item as a dictionary
        new_item = {
            "itemId": item_id,
            "itemName": item_name,
            "quantity": quantity,
            "reserve": reserve,
            "price": price,
            "imageUrl": ""  # Default empty string
        }

        # Upload image to MinIO
        if image is not None:
            try:
                new_item["imageUrl"] = upload_image_to_minio(
                    new_item["itemId"], image)
            except Exception as e:
                # Handle MinIO upload errors
                raise HTTPException(
                    status_code=500,
                    detail=f"Failed to upload image to MinIO: {str(e)}"
                )

        # Insert into MongoDB
        try:
            result = items_collection.insert_one(new_item)

            # Return the inserted item with _id mapped to itemId
            new_item["_id"] = str(result.inserted_id)
        except Exception as e:
            raise HTTPException(
                status_code=500,
                detail=f"Failed to insert item into MongoDB: {str(e)}"
            )

        # Return as dict
        return Item(**new_item)

    except HTTPException:
        # Propagate HTTPExceptions raised above
        raise
    except Exception as e:
        # Catch any other unexpected errors
        raise HTTPException(
            status_code=500,
            detail=f"An unexpected error occurred: {str(e)}"
        )

# --- READ ---


@app.get("/items", response_model=ItemCollection)
def get_all_items():
    """Retrieve all items from the inventory.

    Convert Mongo cursor to a list and exclude the internal _id field so the
    response serializes cleanly for the frontend.
    """
    docs = list(items_collection.find({}, {"_id": 0}))
    return ItemCollection(items=docs)


@app.get("/items/{item_id}", response_model=Item)
def get_item(item_id: int):
    """Retrieve a single item by its item ID."""
    if (
        item := items_collection.find_one({"itemId": item_id})
    ) is not None:
        return item

    raise HTTPException(status_code=404, detail=f"Item {item_id} not found")


# --- UPDATE ---
@app.patch("/items/{item_id}", response_model=Item)
def update_item(
    item_id: int,
    item_name: Optional[str] = Form(None),
    quantity: Optional[int] = Form(None),
    reserve: Optional[int] = Form(None),
    price: Optional[float] = Form(None),
    image: UploadFile = File(None)
):
    """Partially update an existing item by its item ID"""

    # First, check if item exists
    existing_item = items_collection.find_one({"itemId": item_id})
    if not existing_item:
        raise HTTPException(
            status_code=404,
            detail=f"Item {item_id} not found")

    # Calculate available quantity before update
    was_out_of_stock = (
        existing_item.get("quantity", 0) - existing_item.get("reserve", 0)
    ) <= 0

    # Build update fields from form data (only non-None values)
    update_fields = {}

    if item_name is not None:
        update_fields["itemName"] = item_name
    if quantity is not None:
        update_fields["quantity"] = quantity
    if reserve is not None:
        update_fields["reserve"] = reserve
    if price is not None:
        update_fields["price"] = price

    # If new image uploaded, replace image URL
    if image:
        try:
            # Delete old image from MinIO
            old_url = existing_item.get("imageUrl")
            if old_url:
                delete_image_to_minio(old_url)

            # Upload new image
            new_url = upload_image_to_minio(item_id, image)
            update_fields["imageUrl"] = new_url
        except Exception as e:
            raise HTTPException(
                status_code=500,
                detail=f"Image update failed: {str(e)}"
            )

    if not update_fields:
        raise HTTPException(status_code=400,
                            detail="No fields provided for update.")

    # Update provided fields
    update_result = items_collection.find_one_and_update(
        {"itemId": item_id},
        {"$set": update_fields},
        return_document=True    # return updated document
    )

    # Remove MongoDB's _id field before returning
    if "_id" in update_result:
        del update_result["_id"]

    if update_result is not None:
        # Check if item is now back in stock
        new_available = update_result.get(
            "quantity", 0
        ) - update_result.get("reserve", 0)
        is_now_in_stock = new_available > 0

        # If item was out of stock and is now in stock, publish event
        if was_out_of_stock and is_now_in_stock:
            publish_to_rabbitmq(
                routing_key="item.backinstock",
                message={
                    "itemId": item_id,
                    "itemName": update_result.get("itemName"),
                    "availableQuantity": new_available,
                    "price": update_result.get("price"),
                    "imageUrl": update_result.get("imageUrl"),
                },
            )

        return update_result
    else:
        raise HTTPException(
            status_code=404, detail=f"Item {item_id} not found"
        )

    # The update is empty, return existing item
    return existing_item


# --- DELETE ---
@app.delete("/items/{item_id}")
def delete_item(item_id: int):
    """Delete an item from the inventory by its item ID."""
    # First, check if item exists
    existing_item = items_collection.find_one({"itemId": item_id})
    if not existing_item:
        raise HTTPException(
            status_code=404,
            detail=f"Item {item_id} not found")

    try:
        # Delete old image from MinIO
        old_url = existing_item.get("imageUrl")
        if old_url:
            delete_image_to_minio(old_url)
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Image update failed: {str(e)}"
        )

    delete_result = items_collection.delete_one({"itemId": item_id})

    if delete_result.deleted_count == 1:
        return {"message": f"Item {item_id} deleted successfully"}

    raise HTTPException(
        status_code=505,
        detail=f"Item {item_id} delete not successful")


# --- RESERVE INVENTORY ---
@app.post("/inventory/reserve", status_code=status.HTTP_200_OK)
def reserve_inventory(request: ReserveRequest):
    """
    Reserve inventory for an order.
    This decreases available quantity and increases reserve.
    Returns error if insufficient stock is available.
    """
    reserved_items = []

    try:
        try:
            with client.start_session() as session:
                with session.start_transaction():
                    for reserve_item in request.items:
                        qty = reserve_item.quantity
                        result = items_collection.find_one_and_update(
                            {
                                "itemId": reserve_item.itemId,
                                "$expr": {
                                    "$gte": [
                                        {
                                            "$subtract": [
                                                "$quantity",
                                                "$reserve",
                                            ]
                                        },
                                        qty,
                                    ]
                                },
                            },
                            {"$inc": {"reserve": qty}},
                            return_document=True,
                            session=session,
                        )

                        if result is None:
                            existing = items_collection.find_one(
                                {"itemId": reserve_item.itemId},
                                session=session
                            )
                            if existing is None:
                                details = {
                                    "itemId": reserve_item.itemId,
                                    "reason": (
                                        f"Item {reserve_item.itemId} not found"
                                    )
                                }
                            else:
                                available = existing.get(
                                    "quantity", 0
                                ) - existing.get("reserve", 0)
                                details = {
                                    "itemId": reserve_item.itemId,
                                    "requestedQuantity": qty,
                                    "availableQuantity": available,
                                    "reason": (
                                        f"Insufficient stock. "
                                        f"Available: {available}, "
                                        f"Requested: {qty}"
                                    )
                                }
                            raise HTTPException(
                                status_code=status.HTTP_400_BAD_REQUEST,
                                detail={
                                    "success": False,
                                    "message": "Cannot reserve inventory",
                                    "failedItems": [details],
                                },
                            )

                        reserved_items.append({
                            "itemId": result["itemId"],
                            "itemName": result.get("itemName"),
                            "reservedQuantity": qty,
                            "totalReserve": result.get("reserve"),
                            "availableQuantity": (
                                result.get("quantity", 0) -
                                result.get("reserve", 0),
                            )
                        })

        except HTTPException:
            raise
        except Exception:
            # Fallback to per-document atomic updates with best-effort rollback
            applied_changes = []
            rollback_failures = []
            for reserve_item in request.items:
                qty = reserve_item.quantity
                result = items_collection.find_one_and_update(
                    {
                        "itemId": reserve_item.itemId,
                        "$expr": {
                            "$gte": [
                                {
                                    "$subtract": [
                                        "$quantity", "$reserve"
                                    ]
                                },
                                qty
                            ]
                        }
                    },
                    {"$inc": {"reserve": qty}},
                    return_document=True,
                )

                if result is None:
                    existing = items_collection.find_one(
                        {"itemId": reserve_item.itemId})
                    if existing is None:
                        details = {
                            "itemId": reserve_item.itemId,
                            "reason": f"Item {reserve_item.itemId} not found",
                        }
                    else:
                        available = existing.get(
                            "quantity", 0) - existing.get("reserve", 0)
                        details = {
                            "itemId": reserve_item.itemId,
                            "requestedQuantity": qty,
                            "availableQuantity": available,
                            "reason": (
                                f"Insufficient stock. "
                                f"Available: {available}, "
                                f"Requested: {qty}"
                            )
                        }
                    # rollback
                    for applied in reversed(applied_changes):
                        rb = items_collection.find_one_and_update(
                            {"itemId": applied["itemId"]},
                            {"$inc": {"reserve": -applied["delta"]}},
                            return_document=True,
                        )
                        if rb is None:
                            rollback_failures.append(
                                {
                                    "itemId": applied["itemId"],
                                    "delta": -applied["delta"],
                                }
                            )

                    if rollback_failures:
                        raise HTTPException(
                            status_code=500,
                            detail={
                                "success": False,
                                "message": "Rollback failed for some items",
                                "rollbackFailures": rollback_failures,
                                "failedItems": [details],
                            },
                        )

                    raise HTTPException(
                        status_code=400,
                        detail={
                            "success": False,
                            "message": "Cannot reserve inventory",
                            "failedItems": [details],
                        },
                    )

                applied_changes.append(
                    {"itemId": result["itemId"], "delta": qty})
                reserved_items.append({
                    "itemId": result["itemId"],
                    "itemName": result.get("itemName"),
                    "reservedQuantity": qty,
                    "totalReserve": result.get("reserve"),
                    "availableQuantity":
                        result.get("quantity", 0) -
                        result.get("reserve", 0)
                })

        return {
            "success": True,
            "message": f"Successfully reserved {len(reserved_items)} item(s)",
            "reservedItems": reserved_items,
            "orderId": request.orderId,
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail={
                "success": False,
                "message": "Failed to reserve inventory",
                "error": str(e),
            },
        )


# --- RELEASE INVENTORY ---
@app.post("/inventory/release", status_code=status.HTTP_200_OK)
def release_inventory(request: ReleaseRequest):
    """
    Release inventory (previously reserved), e.g., when order is cancelled.
    This decreases the reserve count.
    """
    released_items = []

    try:
        try:
            with client.start_session() as session:
                with session.start_transaction():
                    for release_item in request.items:
                        qty = release_item.quantity
                        result = items_collection.find_one_and_update(
                            {
                                "itemId": release_item.itemId,
                                "$expr": {"$gte": ["$reserve", qty]},
                            },
                            {"$inc": {"reserve": -qty}},
                            return_document=True,
                            session=session,
                        )

                        if result is None:
                            existing = items_collection.find_one({
                                "itemId": release_item.itemId},
                                session=session
                            )
                            if existing is None:
                                details = {
                                    "itemId": release_item.itemId,
                                    "reason": (
                                        f"Item {release_item.itemId} not found"
                                    )
                                }
                            else:
                                current_reserve = existing.get("reserve", 0)
                                details = {
                                    "itemId": release_item.itemId,
                                    "requestedQuantity": qty,
                                    "currentReserve": current_reserve,
                                    "reason": (
                                        f"Cannot release more than reserved. "
                                        f"Reserved: {current_reserve}, "
                                        f"Requested: {qty}"
                                    )
                                }
                            raise HTTPException(
                                status_code=400,
                                detail={
                                    "success": False,
                                    "message": "Cannot release inventory",
                                    "failedItems": [details],
                                },
                            )

                        released_items.append({
                            "itemId": result["itemId"],
                            "itemName": result.get("itemName"),
                            "releasedQuantity": qty,
                            "totalReserve": result.get("reserve"),
                            "availableQuantity": (
                                result.get("quantity", 0) -
                                result.get("reserve", 0)
                            )
                        })

        except HTTPException:
            raise
        except Exception:
            # Fallback to best-effort with checked rollback
            applied_changes = []
            rollback_failures = []
            for release_item in request.items:
                qty = release_item.quantity
                result = items_collection.find_one_and_update(
                    {
                        "itemId": release_item.itemId,
                        "$expr": {"$gte": ["$reserve", qty]},
                    },
                    {"$inc": {"reserve": -qty}},
                    return_document=True,
                )

                if result is None:
                    existing = items_collection.find_one(
                        {"itemId": release_item.itemId})
                    if existing is None:
                        details = {
                            "itemId": release_item.itemId,
                            "reason": f"Item {release_item.itemId} not found"
                        }
                    else:
                        current_reserve = existing.get("reserve", 0)
                        details = {
                            "itemId": release_item.itemId,
                            "requestedQuantity": qty,
                            "currentReserve": current_reserve,
                            "reason": (
                                f"Cannot release more than reserved. "
                                f"Reserved: {current_reserve}, "
                                f"Requested: {qty}"
                            )
                        }

                    for applied in reversed(applied_changes):
                        rb = items_collection.find_one_and_update(
                            {"itemId": applied["itemId"]},
                            {"$inc": {"reserve": applied["delta"]}},
                            return_document=True,
                        )
                        if rb is None:
                            rollback_failures.append({
                                "itemId": applied["itemId"],
                                "delta": applied["delta"]
                            })

                    if rollback_failures:
                        raise HTTPException(
                            status_code=500,
                            detail={
                                "success": False,
                                "message": "Rollback failed for some items",
                                "rollbackFailures": rollback_failures,
                                "failedItems": [details],
                            },
                        )

                    raise HTTPException(
                        status_code=400,
                        detail={
                            "success": False,
                            "message": "Cannot release inventory",
                            "failedItems": [details],
                        },
                    )

                applied_changes.append(
                    {"itemId": result["itemId"], "delta": qty})
                released_items.append({
                    "itemId": result["itemId"],
                    "itemName": result.get("itemName"),
                    "releasedQuantity": qty,
                    "totalReserve": result.get("reserve"),
                    "availableQuantity": (
                        result.get("quantity", 0) - result.get("reserve", 0)
                    )
                })

        return {
            "success": True,
            "message": f"Successfully released {len(released_items)} item(s)",
            "releasedItems": released_items,
            "orderId": request.orderId,
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={
                "success": False,
                "message": "Failed to release inventory",
                "error": str(e),
            },
        )


# --- COMMIT RESERVED INVENTORY ---
@app.post("/inventory/commit", status_code=status.HTTP_200_OK)
def commit_inventory(request: CommitRequest):
    """
    Commit reserved inventory (e.g., when order is completed).
    This decreases both quantity and reserve.
    """
    committed_items = []

    try:
        try:
            with client.start_session() as session:
                with session.start_transaction():
                    for commit_item in request.items:
                        qty = commit_item.quantity
                        result = items_collection.find_one_and_update(
                            {
                                "itemId": commit_item.itemId,
                                "$expr": {
                                    "$and": [
                                        {"$gte": ["$reserve", qty]},
                                        {"$gte": ["$quantity", qty]},
                                    ]
                                },
                            },
                            {"$inc": {"quantity": -qty, "reserve": -qty}},
                            return_document=True,
                            session=session,
                        )

                        if result is None:
                            existing = items_collection.find_one({
                                "itemId": commit_item.itemId},
                                session=session
                            )
                            if existing is None:
                                details = {
                                    "itemId": commit_item.itemId,
                                    "reason": (
                                        f"Item {commit_item.itemId} not found"
                                    )
                                }
                            else:
                                current_reserve = existing.get("reserve", 0)
                                current_quantity = existing.get("quantity", 0)
                                reason = (
                                    "Cannot commit more than reserved"
                                    if current_reserve < qty
                                    else (
                                        f"Insufficient quantity. "
                                        f"Quantity: {current_quantity}, "
                                        f"Requested: {qty}"
                                    )
                                )
                                details = {
                                    "itemId": commit_item.itemId,
                                    "requestedQuantity": qty,
                                    "currentReserve": current_reserve,
                                    "currentQuantity": current_quantity,
                                    "reason": reason,
                                }
                            raise HTTPException(
                                status_code=400,
                                detail={
                                    "success": False,
                                    "message": "Cannot commit inventory",
                                    "failedItems": [details],
                                },
                            )

                        committed_items.append(
                            {
                                "itemId": result["itemId"],
                                "itemName": result.get("itemName"),
                                "committedQuantity": qty,
                                "remainingQuantity": result.get("quantity"),
                                "remainingReserve": result.get("reserve"),
                            }
                        )

        except HTTPException:
            raise
        except Exception:
            applied_changes = []
            rollback_failures = []
            for commit_item in request.items:
                qty = commit_item.quantity
                result = items_collection.find_one_and_update(
                    {
                        "itemId": commit_item.itemId,
                        "$expr": {
                            "$and": [
                                {"$gte": ["$reserve", qty]},
                                {"$gte": ["$quantity", qty]},
                            ]
                        },
                    },
                    {"$inc": {"quantity": -qty, "reserve": -qty}},
                    return_document=True,
                )

                if result is None:
                    existing = items_collection.find_one(
                        {"itemId": commit_item.itemId})
                    if existing is None:
                        details = {
                            "itemId": commit_item.itemId,
                            "reason": f"Item {commit_item.itemId} not found"
                        }
                    else:
                        current_reserve = existing.get("reserve", 0)
                        current_quantity = existing.get("quantity", 0)
                        reason = (
                            "Cannot commit more than reserved"
                            if current_reserve < qty
                            else (
                                f"Insufficient quantity. "
                                f"Quantity: {current_quantity}, "
                                f"Requested: {qty}"
                            )
                        )
                        details = {
                            "itemId": commit_item.itemId,
                            "requestedQuantity": qty,
                            "currentReserve": current_reserve,
                            "currentQuantity": current_quantity,
                            "reason": reason,
                        }

                    for applied in reversed(applied_changes):
                        rb = items_collection.find_one_and_update(
                            {"itemId": applied["itemId"]},
                            {"$inc": {
                                "quantity": applied["delta"],
                                "reserve": applied["delta"]
                            }},
                            return_document=True
                        )
                        if rb is None:
                            rollback_failures.append({
                                "itemId": applied["itemId"],
                                "delta": applied["delta"]
                            })

                    if rollback_failures:
                        raise HTTPException(
                            status_code=500,
                            detail={
                                "success": False,
                                "message": "Rollback failed for some items",
                                "rollbackFailures": rollback_failures,
                                "failedItems": [details],
                            },
                        )

                    raise HTTPException(
                        status_code=400,
                        detail={
                            "success": False,
                            "message": "Cannot commit inventory",
                            "failedItems": [details],
                        },
                    )

                applied_changes.append(
                    {"itemId": result["itemId"], "delta": qty})
                committed_items.append({
                    "itemId": result["itemId"],
                    "itemName": result.get("itemName"),
                    "committedQuantity": qty,
                    "remainingQuantity": result.get("quantity"),
                    "remainingReserve": result.get("reserve")
                })

        return {
            "success": True,
            "message": (
                f"Successfully committed {len(committed_items)} item(s)"
            ),
            "committedItems": committed_items,
            "orderId": request.orderId,
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={
                "success": False,
                "message": "Failed to commit inventory",
                "error": str(e),
            },
        )


@app.post("/inventory/return", status_code=status.HTTP_200_OK)
def return_inventory(request: ReturnRequest):
    """
    Return committed inventory (e.g., when order is cancelled after completion).
    This increases quantity back.
    """
    returned_items = []

    try:
        for return_item in request.items:
            qty = return_item.quantity
            result = items_collection.find_one_and_update(
                {"itemId": return_item.itemId},
                {"$inc": {"quantity": qty}},
                return_document=True,
            )

            if result is None:
                raise HTTPException(
                    status_code=404,
                    detail={
                        "success": False,
                        "message": "Cannot return inventory",
                        "failedItems": [
                            {
                                "itemId": return_item.itemId,
                                "reason": f"Item {return_item.itemId} not found",
                            }
                        ],
                    },
                )

            returned_items.append(
                {
                    "itemId": result["itemId"],
                    "itemName": result.get("itemName"),
                    "returnedQuantity": qty,
                    "newQuantity": result.get("quantity"),
                    "availableQuantity": result.get("quantity", 0)
                    - result.get("reserve", 0),
                }
            )

        was_out_of_stock_items = []
        for returned_item in returned_items:
            old_available = (
                returned_item["availableQuantity"]
                - returned_item["returnedQuantity"]
            )
            if old_available <= 0 and returned_item["availableQuantity"] > 0:
                item_data = items_collection.find_one(
                    {"itemId": returned_item["itemId"]}
                )
                was_out_of_stock_items.append(
                    {
                        "itemId": returned_item["itemId"],
                        "itemName": item_data.get("itemName"),
                        "availableQuantity": returned_item[
                            "availableQuantity"
                        ],
                        "price": item_data.get("price"),
                        "imageUrl": item_data.get("imageUrl"),
                    }
                )

        for item in was_out_of_stock_items:
            publish_to_rabbitmq(routing_key="item.backinstock", message=item)

        return {
            "success": True,
            "message": "Inventory returned successfully",
            "data": returned_items,
            "orderId": request.orderId,
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={
                "success": False,
                "message": "Failed to return inventory",
                "error": str(e),
            },
        )
