# 🎯 Postman Demo Testing Guide

### **Hardcoded Values for Demo:**
- **User ID:** `user123` (used for both purchase and subscription)
- **Test Item:** `itemId: 7` (Potato - $6.70)
- **Payment ID:** `pm_demo_1234567890` (hardcoded for all payments)
- **Email:** `malcolm.limhw@gmail.com` (all notifications go here)

### **Act 1: User123 Places Order**

#### **Request 1.1: Add Item to Cart**
- **Method:** `POST`
- **URL:** `{{CART_URL}}/cart/user123/items`
- **Headers:** `Content-Type: application/json`
- **Body:**
```json
{
  "itemId": {{ITEM_ID}},
  "quantity": 1
}
```
- **Expected Response:** `200 OK` - Item added to cart

#### **Request 1.2: View Cart**
- **Method:** `GET`
- **URL:** `{{CART_URL}}/cart/{{USER_ID}}`
- **Expected Response:** Cart with Potato item, total $6.70

#### **Request 1.3: Initiate Checkout**
- **Method:** `POST`
- **URL:** `{{ORCHESTRATOR_URL}}/checkout`
- **Headers:** `Content-Type: application/json`
- **Body:**
```json
{
  "userId": "{{USER_ID}}",
  "paymentMethodId": "card"
}
```
- **Expected Response:** 
```json
{
  "status": "pending_payment",
  "orderId": "abc12345-6789-def0-1234-567890abcdef",
  "stripeCheckoutUrl": "https://checkout.stripe.com/c/pay/cs_test_...",
  "message": "Please complete payment at Stripe",
  "workflowId": "def45678-9012-abc3-4567-890123456789"
}
```
- **📝 IMPORTANT:** Copy the `orderId` from this response!

#### **Request 1.4: Complete Payment**
- **Method:** `POST`
- **URL:** `{{ORCHESTRATOR_URL}}/webhook/payment-success`
- **Headers:** `Content-Type: application/json`
- **Body:**
```json
{
  "orderId": "YOUR_ORDER_ID_FROM_STEP_1.3",
  "paymentId": "{{PAYMENT_ID}}",
  "userId": "{{USER_ID}}",
  "totalAmount": 6.7,
  "status": "succeeded"
}
```
- **Expected Response:**
```json
{
  "status": "completed",
  "orderId": "YOUR_ORDER_ID",
  "message": "Order completed successfully"
}
```

#### **Request 1.5: Verify Order Confirmed**
- **Method:** `GET`
- **URL:** `{{ORDER_URL}}/orders/YOUR_ORDER_ID`
- **Expected Response:** Order status = `confirmed`, paymentId = `pm_demo_1234567890`

---

### **Act 2: User123 Subscribes to Back-in-Stock Notifications**

#### **Request 2.1: Subscribe to Back-in-Stock Notifications**
- **Method:** `POST`
- **URL:** `{{NOTIFICATION_URL}}/notify/restock`
- **Headers:** `Content-Type: application/json`
- **Body:**
```json
{
  "itemId": {{ITEM_ID}},
  "email": "{{EMAIL}}"
}
```
- **Expected Response:** `200 OK` - Subscription created

---

### **Act 3: User123 Cancels Order**

#### **Request 3.1: Cancel Order**
- **Method:** `POST`
- **URL:** `{{ORCHESTRATOR_URL}}/cancel/YOUR_ORDER_ID`
- **Expected Response:**
```json
{
  "status": "success",
  "orderId": "YOUR_ORDER_ID",
  "message": "Order cancelled and refunded successfully"
}
```

#### **Request 3.2: Verify Inventory Returned**
- **Method:** `GET`
- **URL:** `{{INVENTORY_URL}}/inventory/{{ITEM_ID}}`
- **Expected Response:** `availableQuantity: 1` (returned from cancelled order)

---

### **Act 4: Verify Notifications (The Big Reveal!)**

#### **Check Notification Logs:**
```bash
# Check back-in-stock notification
kubectl logs -l app=notification-service --tail=20 | grep "backinstock"

# Check refund notification
kubectl logs -l app=notification-service --tail=20 | grep "order.refund"

# Check order confirmation notification
kubectl logs -l app=notification-service --tail=20 | grep "order.confirmed"
```

**Expected Log Output:**
```
Found 1 subscription(s) for item 7
Sent restock notification to malcolm.limhw@gmail.com for item Potato
Email sent via SendGrid, status: 202

Sent refund notification for order YOUR_ORDER_ID to user user123
Email sent via SendGrid, status: 202

Sent confirmation notification for order YOUR_ORDER_ID to user user123
Email sent via SendGrid, status: 202
```

---

## **📧 Expected Email Notifications**

**All emails go to `malcolm.limhw@gmail.com`:**

1. **Order Confirmation Email** - Sent after payment completion
2. **Refund Notification Email** - Sent after order cancellation
3. **Back-in-Stock Notification Email** - Sent when inventory is returned

---

## **🔧 Parts That Need to be Changed/Hardcoded**

### **In Code:**
1. **Notification Service** (`notification-service/src/main.py`):
   - `SENDER_EMAIL = "malcolm.limhw@gmail.com"`
   - `RECIPIENT_EMAIL = "malcolm.limhw@gmail.com"`

2. **Orchestrator Service** (`orchestrator-service/src/main.py`):
   - Demo payment ID: `pm_demo_1234567890`
   - Skip refund logic for demo payment IDs

### **In Postman:**
1. **Environment Variables:**
   - `ORCHESTRATOR_URL` - Get from: `minikube service orchestrator-service --url`
   - `CART_URL` - Get from: `minikube service cart-service --url`
   - `INVENTORY_URL` - Get from: `minikube service inventory-service --url`
   - `ORDER_URL` - Get from: `minikube service order-service --url`
   - `NOTIFICATION_URL` - Get from: `minikube service notification-service --url`
   - `USER_ID` - Can be any string (e.g., "user123")
   - `ITEM_ID` - Must match existing inventory item
   - `EMAIL` - Must match hardcoded email in notification service

2. **Request Bodies:**
   - `orderId` - Must be copied from checkout response
   - `totalAmount` - Must match actual cart total
   - `paymentId` - Use hardcoded demo value

### **In Demo:**
1. **Port Forwarding:**
   - Ensure `kubectl port-forward service/orchestrator-service 8003:8003` is running
   - Update `BASE_URL` if using different port

2. **Service URLs:**
   - All requests go through orchestrator service
   - No need to change individual service URLs

---

## **🎯 Demo Highlights**

### **What This Demonstrates:**
1. ✅ **Microservices Architecture** - Multiple services working together
2. ✅ **Saga Pattern** - Order cancellation with compensations
3. ✅ **Event-Driven Architecture** - RabbitMQ notifications
4. ✅ **2-Phase Commit** - Inventory reservation and commitment
5. ✅ **Real-time Notifications** - Email alerts
6. ✅ **Complete User Journey** - Purchase → Subscribe → Cancel → Get Notified

### **Key Technical Features:**
- **Asynchronous Processing** - Webhook completion
- **Compensation Logic** - Automatic rollback on failures
- **Event Publishing** - RabbitMQ message queues
- **Email Notifications** - SendGrid integration
- **Inventory Management** - Real-time stock updates
- **Subscription System** - Back-in-stock notifications

---

## **🚨 Troubleshooting**

### **Common Issues:**

1. **"Not Found" errors:**
   - Check if port-forward is running: `kubectl port-forward service/orchestrator-service 8003:8003 &`
   - Verify services are running: `kubectl get pods`

2. **Order not found:**
   - Ensure you copied the correct `orderId` from checkout response
   - Check if order was created successfully

3. **Notifications not sending:**
   - Check notification service logs: `kubectl logs -l app=notification-service --tail=20`
   - Verify RabbitMQ is running: `kubectl get pods -l app=rabbitmq`

4. **Inventory not updating:**
   - Check inventory service logs: `kubectl logs -l app=inventory-service --tail=20`
   - Verify the item ID exists in inventory

---

