"""Account service Flask application."""

import os
from flask import Flask, jsonify
from flask_cors import CORS
from models import db, User

# Create Flask app
app = Flask(__name__)
CORS(app)

# Database config
# Example: mysql+mysqlconnector://root:root@mysql/appdb
app.config["SQLALCHEMY_DATABASE_URI"] = os.getenv(
    "DATABASE_URL",
    "mysql+mysqlconnector://root:root@localhost/appdb",
)
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False

# Init DB
db.init_app(app)


@app.route("/healthz", methods=["GET"])
def health_check():
    """Health check endpoint."""
    return jsonify({"status": "ok"}), 200


@app.route("/user/<user_id>", methods=["GET"])
def get_user(user_id):
    """Get user by ID.

    Args:
        user_id: The UUID of the user to retrieve.

    Returns:
        JSON response with user data or error message.
    """
    try:
        user = User.query.filter_by(user_id=user_id).first()
        if not user:
            return jsonify({"error": "User not found"}), 404

        return (
            jsonify(
                {
                    "userId": user.user_id,
                    "username": user.username,
                    "address": user.address,
                }
            ),
            200,
        )

    except Exception:  # pylint: disable=broad-except
        return jsonify({"error": "Internal server error"}), 500


if __name__ == "__main__":
    # When running locally (not in Docker), enable debug for hot reload
    app.run(host="0.0.0.0", port=8080, debug=True)
