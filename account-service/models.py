from flask_sqlalchemy import SQLAlchemy
from sqlalchemy.dialects.mysql import CHAR

db = SQLAlchemy()


class User(db.Model):
    __tablename__ = "users"

    user_id = db.Column(CHAR(36), primary_key=True)  # UUID stored as CHAR(36)
    username = db.Column(db.String(100), nullable=False)
    address = db.Column(db.String(255))
