
from flask import (
    Flask, render_template, request,
    redirect, url_for, session
)

import sqlite3
import os
import uuid

from werkzeug.utils import secure_filename
from PIL import Image, UnidentifiedImageError


# =========================
# APP CONFIGURATION
# =========================

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

app = Flask(__name__)

# Set a strong SECRET_KEY in Railway Variables before going public.
app.config["SECRET_KEY"] = os.environ.get(
    "SECRET_KEY", "local-development-only-change-me"
)

app.config["MAX_CONTENT_LENGTH"] = 8 * 1024 * 1024

# Railway: set UPLOAD_FOLDER=/app/static/uploads
UPLOAD_FOLDER = os.environ.get(
    "UPLOAD_FOLDER",
    os.path.join(BASE_DIR, "static", "uploads")
)

# Keep the database inside the persistent uploads directory.
DATABASE = os.environ.get(
    "DATABASE_PATH",
    os.path.join(UPLOAD_FOLDER, "photo_wall.db")
)

app.config["UPLOAD_FOLDER"] = UPLOAD_FOLDER

ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "webp"}

os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(os.path.dirname(os.path.abspath(DATABASE)), exist_ok=True)


# =========================
# DATABASE CONNECTION
# =========================

def get_db_connection():
    conn = sqlite3.connect(DATABASE)
    conn.row_factory = sqlite3.Row
    return conn


# =========================
# DATABASE SETUP
# =========================

def init_db():
    conn = get_db_connection()

    try:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS memories (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                nickname TEXT NOT NULL,
                caption TEXT,
                image TEXT NOT NULL,
                likes INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        columns = [
            row["name"]
            for row in conn.execute(
                "PRAGMA table_info(memories)"
            ).fetchall()
        ]

        if "owner_id" not in columns:
            conn.execute(
                "ALTER TABLE memories ADD COLUMN owner_id TEXT"
            )

        conn.execute("""
            CREATE TABLE IF NOT EXISTS memory_likes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                memory_id INTEGER NOT NULL,
                visitor_id TEXT NOT NULL,
                UNIQUE(memory_id, visitor_id),
                FOREIGN KEY(memory_id) REFERENCES memories(id)
            )
        """)

        conn.commit()

    finally:
        conn.close()


# =========================
# IMAGE VALIDATION
# =========================

def allowed_file(filename):
    return (
        "." in filename
        and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS
    )


# =========================
# HOME PAGE
# =========================

@app.route("/")
def home():
    return render_template("index.html")


# =========================
# PHOTO BOOTH
# =========================

@app.route("/booth")
def booth():
    return render_template("booth.html")


# =========================
# PHOTO WALL
# =========================

@app.route("/wall", methods=["GET", "POST"])
def wall():

    if request.method == "POST":

        if request.form.get("consent") != "on":
            return "Please agree before sharing your memory.", 400

        nickname = request.form.get("nickname", "").strip()
        caption = request.form.get("caption", "").strip()
        photo = request.files.get("photo")

        if not nickname or len(nickname) > 30:
            return "Please enter a nickname (maximum 30 characters).", 400

        if len(caption) > 200:
            return "Caption must be 200 characters or fewer.", 400

        if not photo or photo.filename == "":
            return "Please choose a photo.", 400

        if not allowed_file(photo.filename):
            return "Please upload PNG, JPG, JPEG or WebP.", 400

        # Validate actual image content.
        try:
            photo.stream.seek(0)
            Image.open(photo.stream).verify()
            photo.stream.seek(0)

        except (UnidentifiedImageError, OSError, ValueError):
            return "That file is not a valid image.", 400

        safe_name = secure_filename(photo.filename)

        if "." not in safe_name:
            return "Invalid image filename.", 400

        extension = safe_name.rsplit(".", 1)[1].lower()

        if extension not in ALLOWED_EXTENSIONS:
            return "Invalid image extension.", 400

        filename = f"{uuid.uuid4().hex}.{extension}"
        filepath = os.path.join(UPLOAD_FOLDER, filename)

        photo.save(filepath)

        owner_id = session.setdefault(
            "owner_id",
            uuid.uuid4().hex
        )

        conn = get_db_connection()

        try:
            conn.execute(
                """
                INSERT INTO memories
                (nickname, caption, image, owner_id)
                VALUES (?, ?, ?, ?)
                """,
                (nickname, caption, filename, owner_id)
            )
            conn.commit()

        except Exception:
            if os.path.exists(filepath):
                os.remove(filepath)
            raise

        finally:
            conn.close()

        return redirect(url_for("wall"))

    conn = get_db_connection()

    try:
        memories = conn.execute(
            "SELECT * FROM memories ORDER BY created_at DESC"
        ).fetchall()

    finally:
        conn.close()

    return render_template("wall.html", memories=memories)


# =========================
# LIKE MEMORY
# =========================

@app.route("/like/<int:memory_id>", methods=["POST"])
def like_memory(memory_id):

    visitor_id = session.setdefault(
        "visitor_id",
        uuid.uuid4().hex
    )

    conn = get_db_connection()

    try:
        memory = conn.execute(
            "SELECT id FROM memories WHERE id = ?",
            (memory_id,)
        ).fetchone()

        if memory is None:
            return "Memory not found.", 404

        cursor = conn.execute(
            """
            INSERT OR IGNORE INTO memory_likes
            (memory_id, visitor_id)
            VALUES (?, ?)
            """,
            (memory_id, visitor_id)
        )

        if cursor.rowcount:
            conn.execute(
                """
                UPDATE memories
                SET likes = likes + 1
                WHERE id = ?
                """,
                (memory_id,)
            )

        conn.commit()

    finally:
        conn.close()

    return redirect(url_for("wall"))


# =========================
# DELETE MEMORY
# =========================

@app.route("/delete/<int:memory_id>", methods=["POST"])
def delete_memory(memory_id):

    owner_id = session.get("owner_id")

    if not owner_id:
        return "You cannot delete this memory.", 403

    conn = get_db_connection()

    try:
        memory = conn.execute(
            """
            SELECT image FROM memories
            WHERE id = ? AND owner_id = ?
            """,
            (memory_id, owner_id)
        ).fetchone()

        if memory is None:
            return "Memory not found or you do not own it.", 403

        filename = memory["image"]

        conn.execute(
            "DELETE FROM memory_likes WHERE memory_id = ?",
            (memory_id,)
        )

        conn.execute(
            """
            DELETE FROM memories
            WHERE id = ? AND owner_id = ?
            """,
            (memory_id, owner_id)
        )

        conn.commit()

    finally:
        conn.close()

    filepath = os.path.join(UPLOAD_FOLDER, filename)

    if os.path.exists(filepath):
        os.remove(filepath)

    return redirect(url_for("wall"))


# =========================
# INITIALIZE DATABASE
# =========================

# This runs when Flask/Gunicorn imports this module.
init_db()


# =========================
# RUN APPLICATION LOCALLY
# =========================

if __name__ == "__main__":
    app.run(debug=True)
