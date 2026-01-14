import os
import threading
import time
import pika
import json
import requests
from fastapi import FastAPI, BackgroundTasks, HTTPException
from dotenv import load_dotenv
from sendgrid import SendGridAPIClient
from sendgrid.helpers.mail import Mail
from pymongo import MongoClient
from pydantic import BaseModel

load_dotenv()

# MongoDB Setup
MONGODB_URL = os.getenv("MONGODB_URL", "mongodb://localhost:27017/notifications")
mongo_client = MongoClient(MONGODB_URL)
notifications_db = mongo_client["notifications"]
subscriptions_collection = notifications_db["subscriptions"]

SENDGRID_API_KEY = os.getenv("SENDGRID_API_KEY", "")
SENDER_EMAIL = os.getenv("SENDER_EMAIL", "malcolm.limhw@gmail.com")
RECIPIENT_EMAIL = os.getenv("RECIPIENT_EMAIL", "malcolm.limhw@gmail.com")

RABBITMQ_HOST = "rabbitmq-service"
RABBITMQ_USER = "admin"
RABBITMQ_PASS = "password"
RABBITMQ_QUEUE = "notification_queue"
EXCHANGE_NAME = "supermarket_exchange"
ROUTING_KEYS = ["order.*", "item.*", "payment.*"]

# Inventory Service URL
INVENTORY_SERVICE_URL = os.getenv("INVENTORY_SERVICE_URL", "http://inventory-service:8000")

app = FastAPI(title="Notification Service")


# --- Pydantic Models ---
class RestockSubscription(BaseModel):
    itemId: int
    email: str


@app.get("/")
def root():
    return {"service": "notification-service", "status": "running", "version": "1.0.0"}


@app.get("/health")
def health():
    from datetime import datetime

    return {"status": "healthy", "service": "notification-service", "timestamp": datetime.utcnow().isoformat() + "Z"}


# --- Helper Function to Send Email ---
def send_email_to(to_email: str, subject: str, body: str):
    if not SENDGRID_API_KEY or not SENDER_EMAIL or not to_email:
        print("ERROR: SendGrid credentials are not set. Skipping email.")
        return

    message = Mail(
        from_email=SENDER_EMAIL, to_emails=to_email, subject=subject, html_content=f"<strong>{body}</strong>"
    )
    try:
        sg = SendGridAPIClient(SENDGRID_API_KEY)
        response = sg.send(message)
        print(f"Email sent via SendGrid, status: {response.status_code}")
    except Exception as e:
        print(f"Failed to send email via SendGrid: {e}")


# Back-compat wrapper: uses default RECIPIENT_EMAIL
def send_email(subject: str, body: str):
    send_email_to(RECIPIENT_EMAIL, subject, body)


# --- HTTP Endpoints ---
@app.post("/notify/order")
async def http_notify_order(data: dict, background_tasks: BackgroundTasks):
    message = data.get("message", "Your order status has been updated.")
    subject = f"Order Update: {data.get('orderId', 'N/A')}"
    background_tasks.add_task(send_email_to, RECIPIENT_EMAIL, subject, message)
    return {"status": "Order notification queued"}


@app.post("/notify/restock")
async def register_restock_notification(data: RestockSubscription):
    """Register user for restock notification on out-of-stock item"""
    try:
        # Check for duplicate subscription
        existing = subscriptions_collection.find_one({"itemId": data.itemId, "email": data.email})

        if existing:
            return {
                "status": "already_subscribed",
                "message": f"Already subscribed to notifications for item {data.itemId}",
            }

        # Fetch item details from inventory service
        try:
            response = requests.get(f"{INVENTORY_SERVICE_URL}/items/{data.itemId}", timeout=5)
            if response.status_code == 404:
                raise HTTPException(status_code=404, detail=f"Item {data.itemId} not found")
            response.raise_for_status()
            item_data = response.json()
            item_name = item_data.get("itemName", f"Item {data.itemId}")
        except requests.exceptions.RequestException as e:
            print(f"Failed to fetch item details: {e}")
            # Use a fallback if inventory service is unavailable
            item_name = f"Item {data.itemId}"

        # Insert new subscription
        subscriptions_collection.insert_one(
            {"itemId": data.itemId, "email": data.email, "itemName": item_name, "subscribedAt": time.time()}
        )

        return {"status": "success", "message": f"Subscribed to notifications for {item_name}"}
    except HTTPException:
        raise
    except Exception as e:
        print(f"Error registering subscription: {e}")
        return {"status": "error", "message": str(e)}


# --- RabbitMQ Consumer Logic ---
def on_message_callback(ch, method, properties, body):
    try:
        data = json.loads(body)
        routing_key = method.routing_key
        subject, message = "Supermarket Update", data.get("message", "You have a new update.")

        if "payment.processed" in routing_key:
            subject = f"Payment Processed: #{data.get('orderId', 'N/A')}"
            message = f"Your payment of ${data.get('amount', 'N/A')} has been processed successfully."
        elif "order.confirmed" in routing_key:
            order_id = data.get("orderId", "N/A")
            user_id = data.get("userId", None)
            amount = data.get("totalAmount", "N/A")
            subject = f"Order Confirmed: #{order_id}"
            message = f"Your order {order_id} has been confirmed! Total amount: ${amount}. Thank you for your purchase!"

            # Without a user directory, fall back to RECIPIENT_EMAIL
            send_email_to(RECIPIENT_EMAIL, subject, message)
            print(f"Sent confirmation notification for order {order_id} to user {user_id} (to {RECIPIENT_EMAIL})")
            ch.basic_ack(delivery_tag=method.delivery_tag)
            return
        elif "order.refund" in routing_key:
            order_id = data.get("orderId", "N/A")
            user_id = data.get("userId", None)
            amount = data.get("amount", "N/A")
            subject = f"Order Refund Processed: #{order_id}"
            message = (
                f"Your order {order_id} has been cancelled. "
                f"A refund of ${amount} has been processed to your payment method."
            )
            send_email_to(RECIPIENT_EMAIL, subject, message)
            print(f"Sent refund notification for order {order_id} to user {user_id} (to {RECIPIENT_EMAIL})")
            ch.basic_ack(delivery_tag=method.delivery_tag)
            return
        elif "item.backinstock" in routing_key:
            item_id = data.get("itemId")
            item_name = data.get("itemName", "Item")
            available_qty = data.get("availableQuantity", "N/A")
            price = data.get("price", "N/A")

            # Fetch all subscribers for this item and email each
            subscribers = list(subscriptions_collection.find({"itemId": item_id}))
            if subscribers:
                subject = f"🎉 {item_name} is Back in Stock!"
                message = f"{item_name} is back in stock - {available_qty} units available at ${price}"
                for sub in subscribers:
                    to_email = sub.get("email")
                    if to_email:
                        send_email_to(to_email, subject, message)
                        print(f"Sent restock notification for item {item_id} to {to_email}")

            ch.basic_ack(delivery_tag=method.delivery_tag)
            return
        # Add more routing key conditions as needed...

        print(f"Received '{routing_key}'. Sending email with subject: '{subject}'")
        send_email(subject, message)
        ch.basic_ack(delivery_tag=method.delivery_tag)
    except Exception as e:
        print(f"Error processing message: {e}")
        ch.basic_nack(delivery_tag=method.delivery_tag, requeue=False)


def start_rabbitmq_consumer():
    while True:
        try:
            print("Attempting to connect to RabbitMQ...")
            credentials = pika.PlainCredentials(RABBITMQ_USER, RABBITMQ_PASS)
            parameters = pika.ConnectionParameters(host=RABBITMQ_HOST, credentials=credentials)
            connection = pika.BlockingConnection(parameters)
            channel = connection.channel()

            print("Successfully connected to RabbitMQ!")

            channel.exchange_declare(exchange=EXCHANGE_NAME, exchange_type="topic", durable=True)
            channel.queue_declare(queue=RABBITMQ_QUEUE, durable=True)

            for key in ROUTING_KEYS:
                channel.queue_bind(exchange=EXCHANGE_NAME, queue=RABBITMQ_QUEUE, routing_key=key)

            channel.basic_consume(queue=RABBITMQ_QUEUE, on_message_callback=on_message_callback)

            print("RabbitMQ consumer is waiting for messages...")
            channel.start_consuming()

        except pika.exceptions.AMQPConnectionError as e:
            print(f"Connection failed: {e}. Retrying in 5 seconds...")
            time.sleep(5)
        except Exception as e:
            print(f"An unexpected error occurred: {e}. Retrying in 5 seconds...")
            time.sleep(5)


@app.on_event("startup")
async def startup_event():
    consumer_thread = threading.Thread(target=start_rabbitmq_consumer, daemon=True)
    consumer_thread.start()
