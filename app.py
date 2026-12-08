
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

app = Flask(__name__)

app.config["SECRET_KEY"] = "change-this-later"
app.config["MAX_CONTENT_LENGTH"] = 8 * 1024 * 1024

DATABASE = "photo_wall.db"

UPLOAD_FOLDER = os.path.join("static", "uploads")

app.config["UPLOAD_FOLDER"] = UPLOAD_FOLDER

ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "webp"}

os.makedirs(UPLOAD_FOLDER, exist_ok=True)


# =========================
# DATABASE SETUP
# =========================

def init_db():

    conn = sqlite3.connect(DATABASE)

    # Memories table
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

    # Add owner_id to existing database
    columns = [
        row[1] for row in conn.execute(
            "PRAGMA table_info(memories)"
        ).fetchall()
    ]

    if "owner_id" not in columns:
        conn.execute(
            "ALTER TABLE memories ADD COLUMN owner_id TEXT"
        )

    # Likes table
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

        # Check sharing consent
        if request.form.get("consent") != "on":
            return "Please agree before sharing your memory.", 400

        # Get form information
        nickname = request.form.get("nickname", "").strip()
        caption = request.form.get("caption", "").strip()
        photo = request.files.get("photo")

        # Validate nickname
        if not nickname or len(nickname) > 30:
            return "Please enter a nickname (maximum 30 characters).", 400

        # Validate caption
        if len(caption) > 200:
            return "Caption must be 200 characters or fewer.", 400

        # Check photo
        if not photo or photo.filename == "":
            return "Please choose a photo.", 400

        # Check file extension
        if not allowed_file(photo.filename):
            return "Please upload PNG, JPG, JPEG or WebP.", 400

        # Validate actual image
        try:
            photo.stream.seek(0)

            Image.open(photo.stream).verify()

            photo.stream.seek(0)

        except (UnidentifiedImageError, OSError, ValueError):
            return "That file is not a valid image.", 400

        # Generate unique filename
        safe_name = secure_filename(photo.filename)

        extension = safe_name.rsplit(".", 1)[1].lower()

        filename = f"{uuid.uuid4().hex}.{extension}"

        filepath = os.path.join(UPLOAD_FOLDER, filename)

        photo.save(filepath)

        # Give browser session an owner ID
        owner_id = session.setdefault(
            "owner_id",
            uuid.uuid4().hex
        )

        # Save memory to database
        conn = sqlite3.connect(DATABASE)

        conn.execute(
            """
            INSERT INTO memories
            (nickname, caption, image, owner_id)
            VALUES (?, ?, ?, ?)
            """,
            (nickname, caption, filename, owner_id)
        )

        conn.commit()
        conn.close()

        return redirect(url_for("wall"))

    # Display memories
    conn = sqlite3.connect(DATABASE)

    conn.row_factory = sqlite3.Row

    memories = conn.execute(
        "SELECT * FROM memories ORDER BY created_at DESC"
    ).fetchall()

    conn.close()

    return render_template(
        "wall.html",
        memories=memories
    )


# =========================
# LIKE MEMORY
# =========================

@app.route("/like/<int:memory_id>", methods=["POST"])
def like_memory(memory_id):

    # Give browser session a visitor ID
    visitor_id = session.setdefault(
        "visitor_id",
        uuid.uuid4().hex
    )

    conn = sqlite3.connect(DATABASE)

    # Check if memory exists
    memory = conn.execute(
        "SELECT id FROM memories WHERE id = ?",
        (memory_id,)
    ).fetchone()

    if memory is None:

        conn.close()

        return "Memory not found.", 404

    # Save like only once per browser session
    cursor = conn.execute(
        """
        INSERT OR IGNORE INTO memory_likes
        (memory_id, visitor_id)
        VALUES (?, ?)
        """,
        (memory_id, visitor_id)
    )

    # Increase likes only for new likes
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
    conn.close()

    return redirect(url_for("wall"))


# =========================
# DELETE MEMORY
# =========================

@app.route("/delete/<int:memory_id>", methods=["POST"])
def delete_memory(memory_id):

    # Check owner
    owner_id = session.get("owner_id")

    if not owner_id:
        return "You cannot delete this memory.", 403

    conn = sqlite3.connect(DATABASE)

    # Find memory belonging to this owner
    memory = conn.execute(
        """
        SELECT image FROM memories
        WHERE id = ? AND owner_id = ?
        """,
        (memory_id, owner_id)
    ).fetchone()

    if memory is None:

        conn.close()

        return "Memory not found or you do not own it.", 403

    filename = memory[0]

    # Delete likes
    conn.execute(
        "DELETE FROM memory_likes WHERE memory_id = ?",
        (memory_id,)
    )

    # Delete memory
    conn.execute(
        """
        DELETE FROM memories
        WHERE id = ? AND owner_id = ?
        """,
        (memory_id, owner_id)
    )

    conn.commit()
    conn.close()

    # Delete uploaded image
    filepath = os.path.join(UPLOAD_FOLDER, filename)

    if os.path.exists(filepath):
        os.remove(filepath)

    return redirect(url_for("wall"))


# =========================
# RUN APPLICATION
# =========================

if __name__ == "__main__":

    init_db()

    app.run(debug=True)
@app.route("/like/<int:memory_id>", methods=["POST"])
def like_memory(memory_id):
    visitor_id = session.setdefault("visitor_id", uuid.uuid4().hex)

    conn = sqlite3.connect(DATABASE)

    memory = conn.execute(
        "SELECT id FROM memories WHERE id = ?", (memory_id,)
    ).fetchone()

    if memory is None:
        conn.close()
        return "Memory not found.", 404

    cursor = conn.execute(
        """INSERT OR IGNORE INTO memory_likes
        (memory_id, visitor_id) VALUES (?, ?)""",
        (memory_id, visitor_id)
    )

    if cursor.rowcount:
        conn.execute(
            "UPDATE memories SET likes = likes + 1 WHERE id = ?",
            (memory_id,)
        )

    conn.commit()
    conn.close()

    return redirect(url_for("wall"))