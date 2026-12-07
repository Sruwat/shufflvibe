"""Small SQLAlchemy repository for durable user-facing domain state.

The legacy runtime aggregate remains available for migration compatibility, but
new authenticated chat, notification and report operations use this store.
It deliberately contains no venue Google payloads; those remain display-time
enrichment as required by the venue data policy.
"""

from __future__ import annotations

from datetime import datetime, timezone, timedelta
from typing import Any

import json
import os
from uuid import uuid4

from sqlalchemy import select, text
from sqlalchemy.orm import Session, sessionmaker

from .models import Base, Conversation, Message, Notification, PrivacySettings, Profile, Report, User
from .product_policy import ROOM_MEMBER_INVITE_STATES, vibe_match_label


class DomainStore:
    def __init__(self, engine: Any) -> None:
        self.engine = engine
        self.Session = sessionmaker(bind=engine, expire_on_commit=False)
        # AdminStore owns the one-time schema creation.  Avoid running a
        # second metadata DDL pass during every API import: on Windows this
        # can hold a SQLite/MySQL metadata lock while the HTTP test subprocess
        # is starting.  Availability is checked by the first repository call.
        self.available = True

    @staticmethod
    def _now() -> datetime:
        return datetime.now(timezone.utc)

    def ensure_user(self, user_id: str, *, email: str | None = None, name: str = "") -> None:
        if not self.available:
            return
        with self.Session.begin() as session:
            user = session.get(User, user_id)
            if not user:
                session.add(User(id=user_id, email=email))
            if name or email:
                profile = session.scalar(select(Profile).where(Profile.user_id == user_id))
                if not profile:
                    session.add(Profile(user_id=user_id, display_name=name or (email or "")))
                elif name:
                    profile.display_name = name

    def ensure_domain_schema(self) -> None:
        """Create the small compatibility columns/tables needed by the
        normalized domain repositories.

        The venue catalogue remains owned by AdminStore. These tables contain
        only user-owned application state and are deliberately free of Google
        display payloads.
        """
        with self.engine.begin() as conn:
            for statement in (
                "ALTER TABLE plans ADD COLUMN metadata_json TEXT",
                "ALTER TABLE rooms ADD COLUMN metadata_json TEXT",
                "ALTER TABLE profiles ADD COLUMN avatar_url TEXT",
                "ALTER TABLE privacy_settings ADD COLUMN visibility_json TEXT",
                "ALTER TABLE room_members ADD COLUMN status VARCHAR(24) NOT NULL DEFAULT 'active'",
                "ALTER TABLE room_members ADD COLUMN invited_by VARCHAR(180)",
                "ALTER TABLE room_members ADD COLUMN updated_at VARCHAR(40)",
                "ALTER TABLE join_requests ADD COLUMN invited_by VARCHAR(180)",
                "ALTER TABLE join_requests ADD COLUMN created_at VARCHAR(40)",
                "ALTER TABLE join_requests ADD COLUMN updated_at VARCHAR(40)",
                "ALTER TABLE plans ADD COLUMN start_at VARCHAR(40)",
                "ALTER TABLE plans ADD COLUMN end_at VARCHAR(40)",
                "ALTER TABLE plans ADD COLUMN timezone VARCHAR(64)",
                "ALTER TABLE rooms ADD COLUMN live_started_at VARCHAR(40)",
                "ALTER TABLE rooms ADD COLUMN locked_at VARCHAR(40)",
                "ALTER TABLE rooms ADD COLUMN closed_at VARCHAR(40)",
                "ALTER TABLE rooms ADD COLUMN room_art_id VARCHAR(64)",
                "ALTER TABLE room_proposals ADD COLUMN decided_at VARCHAR(40)",
                "ALTER TABLE notifications ADD COLUMN created_at VARCHAR(40)",
                "ALTER TABLE notifications ADD COLUMN read_at VARCHAR(40)",
            ):
                try:
                    conn.execute(text(statement))
                except Exception:
                    pass
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS room_members (
                    room_id VARCHAR(36) NOT NULL,
                    user_id VARCHAR(180) NOT NULL,
                    role VARCHAR(24) NOT NULL DEFAULT 'member',
                    joined_at VARCHAR(40) NOT NULL,
                    status VARCHAR(24) NOT NULL DEFAULT 'active',
                    invited_by VARCHAR(180),
                    updated_at VARCHAR(40),
                    PRIMARY KEY (room_id, user_id)
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS room_invites (
                    invite_id VARCHAR(64) PRIMARY KEY,
                    room_id VARCHAR(36) NOT NULL,
                    invite_token VARCHAR(180) UNIQUE NOT NULL,
                    created_by VARCHAR(180) NOT NULL,
                    expires_at VARCHAR(40),
                    used_by VARCHAR(180),
                    created_at VARCHAR(40) NOT NULL
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS message_receipts (
                    message_id VARCHAR(64) NOT NULL,
                    user_id VARCHAR(180) NOT NULL,
                    read_at VARCHAR(40) NOT NULL,
                    PRIMARY KEY (message_id, user_id)
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS notification_reads (
                    notification_id VARCHAR(64) NOT NULL,
                    user_id VARCHAR(180) NOT NULL,
                    read_at VARCHAR(40) NOT NULL,
                    PRIMARY KEY (notification_id, user_id)
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS conversation_members (
                    conversation_id VARCHAR(64) NOT NULL,
                    user_id VARCHAR(180) NOT NULL,
                    PRIMARY KEY (conversation_id, user_id)
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS room_likes (
                    room_id VARCHAR(36) NOT NULL,
                    user_id VARCHAR(180) NOT NULL,
                    created_at VARCHAR(40) NOT NULL,
                    PRIMARY KEY (room_id, user_id)
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS room_presence (
                    room_id VARCHAR(36) NOT NULL,
                    user_id VARCHAR(180) NOT NULL,
                    stop_index INTEGER NOT NULL DEFAULT 0,
                    relative_offset FLOAT NOT NULL DEFAULT 0,
                    updated_at VARCHAR(40) NOT NULL,
                    PRIMARY KEY (room_id, user_id)
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS room_proposals (
                    id VARCHAR(64) PRIMARY KEY,
                    room_id VARCHAR(36) NOT NULL,
                    proposer_id VARCHAR(180) NOT NULL,
                    kind VARCHAR(32) NOT NULL,
                    payload TEXT NOT NULL,
                    status VARCHAR(24) NOT NULL DEFAULT 'pending',
                    created_at VARCHAR(40) NOT NULL
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS media_assets (
                    id VARCHAR(64) PRIMARY KEY,
                    owner_id VARCHAR(180) NOT NULL,
                    kind VARCHAR(32) NOT NULL,
                    storage_key VARCHAR(512) NOT NULL,
                    content_type VARCHAR(120) NOT NULL,
                    byte_size BIGINT NOT NULL,
                    status VARCHAR(24) NOT NULL DEFAULT 'pending',
                    created_at VARCHAR(40) NOT NULL,
                    deleted_at VARCHAR(40)
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS room_art (
                    id VARCHAR(64) PRIMARY KEY,
                    room_id VARCHAR(36) NOT NULL,
                    media_id VARCHAR(64),
                    preset_key VARCHAR(120),
                    crop_json TEXT,
                    created_by VARCHAR(180) NOT NULL,
                    created_at VARCHAR(40) NOT NULL,
                    active TINYINT(1) NOT NULL DEFAULT 1
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS call_sessions (
                    id VARCHAR(64) PRIMARY KEY,
                    room_id VARCHAR(36) NOT NULL,
                    provider VARCHAR(32) NOT NULL,
                    provider_room VARCHAR(180) NOT NULL,
                    status VARCHAR(24) NOT NULL DEFAULT 'active',
                    created_by VARCHAR(180) NOT NULL,
                    created_at VARCHAR(40) NOT NULL,
                    ended_at VARCHAR(40)
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS friendships (
                    id VARCHAR(64) PRIMARY KEY,
                    requester_id VARCHAR(180) NOT NULL,
                    addressee_id VARCHAR(180) NOT NULL,
                    status VARCHAR(24) NOT NULL DEFAULT 'pending',
                    created_at VARCHAR(40) NOT NULL,
                    UNIQUE (requester_id, addressee_id)
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS gatherings (
                    id VARCHAR(64) PRIMARY KEY,
                    owner_id VARCHAR(180) NOT NULL,
                    name VARCHAR(160) NOT NULL,
                    status VARCHAR(32) NOT NULL DEFAULT 'gathering',
                    wheel_owner_id VARCHAR(180) NOT NULL,
                    conversation_id VARCHAR(64),
                    created_at VARCHAR(40) NOT NULL
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS gathering_members (
                    gathering_id VARCHAR(64) NOT NULL,
                    user_id VARCHAR(180) NOT NULL,
                    role VARCHAR(24) NOT NULL DEFAULT 'member',
                    invite_status VARCHAR(24) NOT NULL DEFAULT 'pending',
                    skeleton TEXT NOT NULL,
                    joined_at VARCHAR(40),
                    PRIMARY KEY (gathering_id, user_id)
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS wheel_requests (
                    id VARCHAR(64) PRIMARY KEY,
                    gathering_id VARCHAR(64) NOT NULL,
                    requester_id VARCHAR(180) NOT NULL,
                    status VARCHAR(24) NOT NULL DEFAULT 'pending',
                    created_at VARCHAR(40) NOT NULL
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS gathering_proposals (
                    id VARCHAR(64) PRIMARY KEY,
                    gathering_id VARCHAR(64) NOT NULL,
                    kind VARCHAR(32) NOT NULL,
                    payload TEXT NOT NULL,
                    status VARCHAR(24) NOT NULL DEFAULT 'pending',
                    created_at VARCHAR(40) NOT NULL
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS capsules_members (
                    capsule_id VARCHAR(64) NOT NULL,
                    user_id VARCHAR(180) NOT NULL,
                    approved INTEGER NOT NULL DEFAULT 0,
                    PRIMARY KEY (capsule_id, user_id)
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS blocked_users (
                    user_id VARCHAR(180) NOT NULL,
                    target_id VARCHAR(180) NOT NULL,
                    created_at VARCHAR(40) NOT NULL,
                    PRIMARY KEY (user_id, target_id)
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS plan_location_consents (
                    plan_id VARCHAR(36) PRIMARY KEY,
                    user_id VARCHAR(180) NOT NULL,
                    approved INTEGER NOT NULL DEFAULT 0,
                    updated_at VARCHAR(40) NOT NULL
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS admin_feature_flags (
                    name VARCHAR(80) PRIMARY KEY,
                    enabled INTEGER NOT NULL DEFAULT 0,
                    updated_at VARCHAR(40) NOT NULL,
                    updated_by VARCHAR(180) NOT NULL DEFAULT 'system'
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS saved_venues (
                    user_id VARCHAR(180) NOT NULL,
                    venue_id VARCHAR(255) NOT NULL,
                    created_at VARCHAR(40) NOT NULL,
                    PRIMARY KEY (user_id, venue_id)
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS stories (
                    id VARCHAR(64) PRIMARY KEY,
                    author_id VARCHAR(180) NOT NULL,
                    media_url TEXT NOT NULL,
                    media_type VARCHAR(32) NOT NULL DEFAULT 'image',
                    caption VARCHAR(500) NOT NULL DEFAULT '',
                    visibility VARCHAR(24) NOT NULL DEFAULT 'friends',
                    created_at VARCHAR(40) NOT NULL,
                    expires_at VARCHAR(40) NOT NULL
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS posts (
                    id VARCHAR(64) PRIMARY KEY,
                    author_id VARCHAR(180) NOT NULL,
                    room_id VARCHAR(64),
                    title VARCHAR(180) NOT NULL,
                    caption VARCHAR(1000) NOT NULL DEFAULT '',
                    visibility VARCHAR(24) NOT NULL DEFAULT 'friends',
                    sealed INTEGER NOT NULL DEFAULT 1,
                    created_at VARCHAR(40) NOT NULL
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS post_media (
                    id VARCHAR(64) PRIMARY KEY,
                    post_id VARCHAR(64) NOT NULL,
                    media_url TEXT NOT NULL,
                    sort_order INTEGER NOT NULL DEFAULT 0
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS post_likes (
                    post_id VARCHAR(64) NOT NULL,
                    user_id VARCHAR(180) NOT NULL,
                    created_at VARCHAR(40) NOT NULL,
                    PRIMARY KEY (post_id, user_id)
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS post_comments (
                    id VARCHAR(64) PRIMARY KEY,
                    post_id VARCHAR(64) NOT NULL,
                    user_id VARCHAR(180) NOT NULL,
                    body VARCHAR(1000) NOT NULL,
                    created_at VARCHAR(40) NOT NULL,
                    deleted INTEGER NOT NULL DEFAULT 0
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS muted_users (
                    user_id VARCHAR(180) NOT NULL,
                    target_id VARCHAR(180) NOT NULL,
                    created_at VARCHAR(40) NOT NULL,
                    PRIMARY KEY (user_id, target_id)
                )
            """))
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS room_music (
                    room_id VARCHAR(64) PRIMARY KEY,
                    track_id VARCHAR(120) NOT NULL,
                    title VARCHAR(180) NOT NULL,
                    artist VARCHAR(180) NOT NULL,
                    updated_by VARCHAR(180) NOT NULL,
                    updated_at VARCHAR(40) NOT NULL
                )
            """))
            # Keep the existing contract fixture available from the canonical
            # store; it is a locked sample room, not an application fallback.
            ignore = "INSERT IGNORE" if conn.dialect.name == "mysql" else "INSERT OR IGNORE"
            conn.execute(text(f"{ignore} INTO users(id,email) VALUES ('demo-user','demo@shuffl.local')"))
            conn.execute(text(f"{ignore} INTO plans(id,user_id,style,chemistry,status,metadata_json) VALUES ('plan-demo','demo-user','Open Night','{{}}','locked',:metadata)"), {"metadata": self._json({"id": "plan-demo", "user_id": "demo-user", "venue_types": [], "stops": 1, "locked": True})})
            conn.execute(text(f"{ignore} INTO rooms(id,host_id,title,visibility,status,metadata_json) VALUES ('room-demo','demo-user','Friday night, open to the city','public','hosted',:metadata)"), {"metadata": self._json({"id": "room-demo", "owner_id": "demo-user", "plan_id": "plan-demo", "chemistry": {}})})
            conn.execute(text(f"{ignore} INTO room_members(room_id,user_id,role,joined_at) VALUES ('room-demo','demo-user','host',:now)"), {"now": self._now().isoformat()})

    @staticmethod
    def _json(value: Any) -> str:
        return json.dumps(value, ensure_ascii=False, default=str)

    def profile_get(self, user_id: str) -> dict[str, Any]:
        self.ensure_user(user_id)
        with self.engine.connect() as conn:
            row = conn.execute(text("SELECT display_name,city,pronouns,bio,preferences,avatar_url FROM profiles WHERE user_id=:id"), {"id": user_id}).mappings().first()
        if not row:
            return {"name": "", "city": "New Delhi", "pronouns": "", "bio": "", "preferences": {}}
        preferences = row.get("preferences") or {}
        if isinstance(preferences, str):
            try: preferences = json.loads(preferences)
            except ValueError: preferences = {}
        return {"name": row.get("display_name") or "", "city": row.get("city") or "New Delhi", "pronouns": row.get("pronouns") or "", "bio": row.get("bio") or "", "avatar_url": row.get("avatar_url") or "", "preferences": preferences}

    @staticmethod
    def _vibe_match(left: dict[str, Any], right: dict[str, Any]) -> tuple[int, str] | None:
        shared = [key for key in set(left) & set(right) if isinstance(left.get(key), (int, float)) and isinstance(right.get(key), (int, float))]
        if not shared:
            return None
        distance = sum(min(100.0, abs(float(left[key]) - float(right[key]))) for key in shared) / len(shared)
        score = max(0, min(100, round(100 - distance)))
        label = vibe_match_label(score)
        return score, label

    def people_search(self, user_id: str, query: str = "", limit: int = 24) -> list[dict[str, Any]]:
        """Return discoverable member profiles for room and capsule invites."""
        self.ensure_user(user_id)
        needle = f"%{query.strip().lower()}%"
        with self.engine.connect() as conn:
            rows = conn.execute(text("""
                SELECT u.id AS id,
                       COALESCE(NULLIF(p.display_name, ''), u.name, '') AS name,
                       COALESCE(p.city, 'New Delhi') AS city,
                       COALESCE(p.bio, '') AS bio,
                       COALESCE(ps.discoverability, 1) AS discoverable
                FROM auth_users u
                LEFT JOIN profiles p ON p.user_id = u.id
                LEFT JOIN privacy_settings ps ON ps.user_id = u.id
                WHERE u.id <> :user_id
                  AND COALESCE(u.status, 'active') = 'active'
                  AND COALESCE(ps.discoverability, 1) = 1
                  AND (:query = '' OR LOWER(COALESCE(NULLIF(p.display_name, ''), u.name, '')) LIKE :needle)
                ORDER BY LOWER(COALESCE(NULLIF(p.display_name, ''), u.name, '')) ASC
                LIMIT :limit
            """), {"user_id": user_id, "query": query.strip().lower(), "needle": needle, "limit": limit}).mappings().all()
        mine = self.latest_assessment(user_id)
        mine_scores = (mine or {}).get("scores", {})
        results: list[dict[str, Any]] = []
        for row in rows:
            item = dict(row)
            latest = self.latest_assessment(str(item["id"]))
            item.pop("discoverable", None)
            item["vibe_name"] = (latest or {}).get("vibe_name", "")
            item["vibe_completed_at"] = (latest or {}).get("completed_at")
            item["vibe_available"] = bool(latest and latest.get("scores"))
            match = self._vibe_match(mine_scores, (latest or {}).get("scores", {})) if mine_scores and latest else None
            item["vibe_match_score"] = match[0] if match else None
            item["vibe_match_label"] = match[1] if match else "Complete today’s vibe to see a match"
            results.append(item)
        results.sort(key=lambda item: (item["vibe_match_score"] is not None, item["vibe_match_score"] or -1, str(item.get("name", "")).lower()), reverse=True)
        return results

    def profile_update(self, user_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        self.ensure_user(user_id, name=payload.get("name", ""))
        with self.engine.begin() as conn:
            conn.execute(text("""UPDATE profiles SET display_name=:name, city=:city, pronouns=:pronouns, bio=:bio, avatar_url=:avatar_url, preferences=:preferences WHERE user_id=:id"""), {"id": user_id, "name": payload.get("name", ""), "city": payload.get("city", "New Delhi"), "pronouns": payload.get("pronouns", ""), "bio": payload.get("bio", ""), "avatar_url": payload.get("avatar_url", ""), "preferences": self._json(payload.get("preferences", {}))})
        return self.profile_get(user_id)

    def profile_delete(self, user_id: str) -> None:
        with self.engine.begin() as conn:
            for table, column in (("profiles", "user_id"), ("assessment_sessions", "user_id"), ("notifications", "user_id"), ("privacy_settings", "user_id"), ("blocked_users", "user_id"), ("blocked_users", "target_id")):
                try: conn.execute(text(f"DELETE FROM {table} WHERE {column}=:id"), {"id": user_id})
                except Exception: pass

    def privacy_get(self, user_id: str) -> dict[str, Any]:
        self.ensure_user(user_id)
        with self.engine.connect() as conn:
            row = conn.execute(text("SELECT location_sharing,approximate_presence,discoverability,visibility_json FROM privacy_settings WHERE user_id=:id"), {"id": user_id}).mappings().first()
        visibility = {}
        if row and row.get("visibility_json"):
            try: visibility = json.loads(row["visibility_json"]) if isinstance(row["visibility_json"], str) else row["visibility_json"]
            except ValueError: visibility = {}
        return {"location_sharing": bool(row["location_sharing"]) if row else False, "approximate_presence": bool(row["approximate_presence"]) if row else True, "discoverability": bool(row["discoverability"]) if row else True, "visibility": visibility}

    def privacy_update(self, user_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        self.ensure_user(user_id)
        with self.engine.begin() as conn:
            params = {"id": user_id, "location": int(payload["location_sharing"]), "presence": int(payload["approximate_presence"]), "discoverability": int(payload["discoverability"]), "visibility": self._json(payload.get("visibility", {}))}
            exists = conn.execute(text("SELECT 1 FROM privacy_settings WHERE user_id=:id"), {"id": user_id}).first()
            if exists:
                conn.execute(text("UPDATE privacy_settings SET location_sharing=:location,approximate_presence=:presence,discoverability=:discoverability,visibility_json=:visibility WHERE user_id=:id"), params)
            else:
                conn.execute(text("INSERT INTO privacy_settings(user_id,location_sharing,approximate_presence,discoverability,visibility_json) VALUES (:id,:location,:presence,:discoverability,:visibility)"), params)
        return {**payload, "visibility": payload.get("visibility", {})}

    def add_assessment(self, user_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        self.ensure_user(user_id)
        record_id = str(uuid4()); now = self._now(); now_text = now.isoformat()
        india = timezone(timedelta(hours=5, minutes=30))
        now_ist = now.astimezone(india)
        reset = now_ist.replace(hour=1, minute=30, second=0, microsecond=0)
        if now_ist < reset:
            reset = reset - timedelta(days=1)
        reset = reset.astimezone(timezone.utc)
        with self.engine.begin() as conn:
            existing = conn.execute(text("SELECT id FROM assessment_sessions WHERE user_id=:user AND created_at>=:reset ORDER BY created_at DESC LIMIT 1"), {"user": user_id, "reset": reset.isoformat()}).first()
            if existing:
                raise ValueError("Daily Swipe already completed for today")
            conn.execute(text("INSERT INTO assessment_sessions(id,user_id,scores_raw,scores_rescaled,vibe_name,status,created_at) VALUES (:id,:user,:raw,:rescaled,:vibe,'completed',:created)"), {"id": record_id, "user": user_id, "raw": self._json(payload.get("scores", {})), "rescaled": self._json(payload.get("scores", {})), "vibe": payload.get("vibe_name", ""), "created": now_text})
            for index, exposure in enumerate(payload.get("exposures", [])):
                card_id = str(exposure.get("card_id") or "")
                if not card_id:
                    continue
                conn.execute(text("""INSERT INTO card_exposures
                    (id,assessment_id,card_id,factor,action,score,ended_by,latency_ms,exposure_index)
                    VALUES (:id,:assessment,:card,:factor,:action,:score,:ended,:latency,:index)"""), {
                    "id": str(uuid4()), "assessment": record_id, "card": card_id,
                    "factor": str(exposure.get("factor") or ""), "action": exposure.get("action"),
                    "score": exposure.get("score"), "ended": exposure.get("ended_by"),
                    "latency": max(0, int(exposure.get("latency_ms") or 0)),
                    "index": int(exposure.get("index", index)),
                })
        return {"id": record_id, "user_id": user_id, **payload, "completed_at": now_text}

    def latest_assessment(self, user_id: str) -> dict[str, Any] | None:
        with self.engine.connect() as conn:
            row = conn.execute(text("SELECT * FROM assessment_sessions WHERE user_id=:id ORDER BY created_at DESC LIMIT 1"), {"id": user_id}).mappings().first()
        if not row: return None
        scores = row.get("scores_raw") or {}
        if isinstance(scores, str):
            try: scores = json.loads(scores)
            except ValueError: scores = {}
        return {"id": row["id"], "user_id": user_id, "scores": scores, "vibe_name": row.get("vibe_name") or "", "completed_at": row.get("created_at")}

    def reset_assessments_before(self, reset_at: datetime) -> None:
        """Apply the daily 01:30 server reset to persisted vibe sessions."""
        with self.engine.begin() as conn:
            conn.execute(text("DELETE FROM card_exposures WHERE assessment_id IN (SELECT id FROM assessment_sessions WHERE created_at<:reset)"), {"reset": reset_at.isoformat()})
            conn.execute(text("DELETE FROM assessment_sessions WHERE created_at<:reset"), {"reset": reset_at.isoformat()})

    def add_skeleton(self, user_id: str, payload: dict[str, Any], durations: list[float]) -> dict[str, Any]:
        self.ensure_user(user_id); skeleton_id = str(uuid4()); now = self._now(); now_text = now.isoformat()
        metadata = {**payload, "stop_durations": durations}
        with self.engine.begin() as conn:
            conn.execute(text("INSERT INTO plans(id,user_id,style,chemistry,status,metadata_json) VALUES (:id,:user,:style,:chemistry,'skeleton',:metadata)"), {"id": skeleton_id, "user": user_id, "style": "Skeleton", "chemistry": self._json(payload.get("scores", {})), "metadata": self._json(metadata)})
        return {"id": skeleton_id, "user_id": user_id, **metadata, "created_at": now_text}

    def latest_skeleton(self, user_id: str) -> dict[str, Any] | None:
        with self.engine.connect() as conn:
            row = conn.execute(text("SELECT * FROM plans WHERE user_id=:id AND status='skeleton' ORDER BY id DESC LIMIT 1"), {"id": user_id}).mappings().first()
        if not row: return None
        metadata = row.get("metadata_json") or "{}"
        try: metadata = json.loads(metadata) if isinstance(metadata, str) else metadata
        except ValueError: metadata = {}
        return {"id": row["id"], "user_id": user_id, **metadata, "created_at": row.get("created_at")}

    def location_consent(self, plan_id: str, user_id: str, approved: bool | None = None) -> bool:
        if approved is not None:
            with self.engine.begin() as conn:
                params = {"plan": plan_id, "user": user_id, "approved": int(approved), "now": self._now().isoformat()}
                if conn.execute(text("SELECT 1 FROM plan_location_consents WHERE plan_id=:plan"), {"plan": plan_id}).first():
                    conn.execute(text("UPDATE plan_location_consents SET user_id=:user,approved=:approved,updated_at=:now WHERE plan_id=:plan"), params)
                else:
                    conn.execute(text("INSERT INTO plan_location_consents(plan_id,user_id,approved,updated_at) VALUES (:plan,:user,:approved,:now)"), params)
        with self.engine.connect() as conn:
            row = conn.execute(text("SELECT approved FROM plan_location_consents WHERE plan_id=:plan AND user_id=:user"), {"plan": plan_id, "user": user_id}).scalar()
        return bool(row)

    def block_user(self, user_id: str, target_id: str) -> None:
        with self.engine.begin() as conn:
            if not conn.execute(text("SELECT 1 FROM blocked_users WHERE user_id=:user AND target_id=:target"), {"user": user_id, "target": target_id}).first():
                conn.execute(text("INSERT INTO blocked_users(user_id,target_id,created_at) VALUES (:user,:target,:now)"), {"user": user_id, "target": target_id, "now": self._now().isoformat()})

    def unblock_user(self, user_id: str, target_id: str) -> None:
        with self.engine.begin() as conn:
            conn.execute(text("DELETE FROM blocked_users WHERE user_id=:user AND target_id=:target"), {"user": user_id, "target": target_id})

    def blocked_users(self, user_id: str) -> list[str]:
        with self.engine.connect() as conn:
            return [str(row[0]) for row in conn.execute(text("SELECT target_id FROM blocked_users WHERE user_id=:user ORDER BY target_id"), {"user": user_id}).all()]

    def feature_flags(self) -> dict[str, bool]:
        with self.engine.connect() as conn:
            rows = conn.execute(text("SELECT name,enabled FROM admin_feature_flags ORDER BY name")).all()
        defaults = {"capsules": True, "heatmap": True, "live_chat": True}
        flags = {str(row[0]): bool(row[1]) for row in rows}
        defaults.update(flags)
        return defaults

    def set_feature_flag(self, name: str, enabled: bool, actor: str = "system") -> dict[str, bool]:
        with self.engine.begin() as conn:
            params = {"name": name, "enabled": int(enabled), "now": self._now().isoformat(), "actor": actor}
            if conn.execute(text("SELECT 1 FROM admin_feature_flags WHERE name=:name"), {"name": name}).first():
                conn.execute(text("UPDATE admin_feature_flags SET enabled=:enabled,updated_at=:now,updated_by=:actor WHERE name=:name"), params)
            else:
                conn.execute(text("INSERT INTO admin_feature_flags(name,enabled,updated_at,updated_by) VALUES (:name,:enabled,:now,:actor)"), params)
        return self.feature_flags()

    def _json_obj(self, raw: Any) -> dict[str, Any]:
        if isinstance(raw, dict):
            return raw
        try:
            return json.loads(raw or "{}")
        except (TypeError, ValueError):
            return {}

    def create_plan(self, plan: dict[str, Any]) -> dict[str, Any]:
        self.ensure_user(plan["user_id"])
        with self.engine.begin() as conn:
            conn.execute(text("""INSERT INTO plans
                (id,user_id,style,chemistry,status,metadata_json,start_at,end_at,timezone)
                VALUES (:id,:user,:style,:chemistry,:status,:metadata,:start_at,:end_at,:timezone)"""), {
                "id": plan["id"], "user": plan["user_id"], "style": plan.get("style", plan.get("title", "")),
                "chemistry": self._json(plan.get("chemistry", {})), "status": plan.get("status", "draft"),
                "metadata": self._json(plan), "start_at": plan.get("start_at"), "end_at": plan.get("end_at"), "timezone": plan.get("timezone", "Asia/Kolkata"),
            })
            for stop in plan.get("selected_stops", []):
                conn.execute(text("""INSERT INTO plan_stops
                    (id,plan_id,stop_index,venue_id,venue_type,duration_share,arrival_window)
                    VALUES (:id,:plan,:idx,:venue,:venue_type,:duration,:arrival)"""), {
                    "id": uuid4().hex, "plan": plan["id"], "idx": int(stop.get("stop_index", 0)),
                    "venue": stop.get("venue_id"), "duration": int(float(plan.get("duration_hours", 1)) * 60 / max(1, len(plan.get("selected_stops", [])))),
                    "venue_type": stop.get("name", "venue"), "arrival": self._json({"name": stop.get("name", ""), "area": stop.get("area", "")}),
                })
        return plan

    def get_plan(self, plan_id: str) -> dict[str, Any] | None:
        with self.engine.connect() as conn:
            row = conn.execute(text("SELECT * FROM plans WHERE id=:id"), {"id": plan_id}).mappings().first()
            if not row:
                return None
            stops = conn.execute(text("SELECT * FROM plan_stops WHERE plan_id=:id ORDER BY stop_index"), {"id": plan_id}).mappings().all()
        plan = self._json_obj(row.get("metadata_json"))
        plan.update({"id": row["id"], "user_id": row["user_id"], "style": row.get("style") or plan.get("style", ""), "status": row.get("status") or plan.get("status", "draft"), "locked": (row.get("status") == "locked") or bool(plan.get("locked")), "start_at": row.get("start_at") or plan.get("start_at"), "end_at": row.get("end_at") or plan.get("end_at"), "timezone": row.get("timezone") or plan.get("timezone") or "Asia/Kolkata"})
        selected = []
        for stop in stops:
            meta = self._json_obj(stop.get("arrival_window"))
            selected.append({"venue_id": stop.get("venue_id"), "name": meta.get("name", ""), "area": meta.get("area", ""), "stop_index": int(stop.get("stop_index", 0))})
        if selected:
            plan["selected_stops"] = selected
            plan["stops"] = [f"{item['name']} · {item['area']}" for item in selected]
        return plan

    def update_plan_stops(self, plan_id: str, stops: list[dict[str, Any]]) -> dict[str, Any] | None:
        with self.engine.begin() as conn:
            row = conn.execute(text("SELECT status,metadata_json FROM plans WHERE id=:id"), {"id": plan_id}).mappings().first()
            if not row:
                return None
            if row.get("status") == "locked":
                raise ValueError("Locked plans cannot change stops")
            conn.execute(text("DELETE FROM plan_stops WHERE plan_id=:id"), {"id": plan_id})
            for stop in stops:
                conn.execute(text("""INSERT INTO plan_stops
                    (id,plan_id,stop_index,venue_id,venue_type,duration_share,arrival_window)
                    VALUES (:id,:plan,:idx,:venue,:venue_type,:duration,:arrival)"""), {
                    "id": uuid4().hex, "plan": plan_id, "idx": int(stop["stop_index"]), "venue": stop.get("venue_id"),
                    "venue_type": stop.get("name", "venue"), "duration": 60, "arrival": self._json({"name": stop.get("name", ""), "area": stop.get("area", "")}),
                })
            metadata = self._json_obj(row.get("metadata_json")); metadata["selected_stops"] = stops; metadata["locked"] = False
            conn.execute(text("UPDATE plans SET metadata_json=:metadata,status='draft' WHERE id=:id"), {"id": plan_id, "metadata": self._json(metadata)})
        return self.get_plan(plan_id)

    def lock_plan(self, plan_id: str) -> dict[str, Any] | None:
        with self.engine.begin() as conn:
            row = conn.execute(text("SELECT metadata_json FROM plans WHERE id=:id"), {"id": plan_id}).mappings().first()
            if not row:
                return None
            metadata = self._json_obj(row.get("metadata_json")); metadata["locked"] = True; metadata["status"] = "locked"
            conn.execute(text("UPDATE plans SET status='locked',metadata_json=:metadata WHERE id=:id"), {"id": plan_id, "metadata": self._json(metadata)})
        return self.get_plan(plan_id)

    def list_user_plans(self, user_id: str) -> list[dict[str, Any]]:
        with self.engine.connect() as conn:
            rows = conn.execute(text("SELECT id FROM plans WHERE user_id=:user AND status<>'skeleton' ORDER BY id DESC"), {"user": user_id}).all()
        return [plan for row in rows if (plan := self.get_plan(str(row[0])))]

    def create_room(self, room: dict[str, Any]) -> dict[str, Any]:
        self.ensure_user(room["owner_id"])
        members = list(dict.fromkeys([room["owner_id"], *room.get("member_ids", room.get("members", []))]))
        with self.engine.begin() as conn:
            conn.execute(text("""INSERT INTO rooms(id,host_id,title,visibility,status,metadata_json)
                VALUES (:id,:host,:title,:visibility,:status,:metadata)"""), {
                "id": room["id"], "host": room["owner_id"], "title": room["title"], "visibility": room["visibility"],
                "status": room.get("status", "draft"), "metadata": self._json(room),
            })
            for member in members:
                self.ensure_user(member)
                conn.execute(text("INSERT INTO room_members(room_id,user_id,role,joined_at,status,updated_at) VALUES (:room,:user,:role,:now,'active',:now)"), {"room": room["id"], "user": member, "role": "host" if member == room["owner_id"] else "member", "now": self._now().isoformat()})
            conn.execute(text("INSERT INTO conversations(id,room_id,kind,title) VALUES (:id,:room,'group',:title)"), {"id": f"conversation-{room['id']}", "room": room["id"], "title": room["title"]})
        return self.get_room(room["id"])

    def get_room(self, room_id: str) -> dict[str, Any] | None:
        with self.engine.connect() as conn:
            row = conn.execute(text("SELECT * FROM rooms WHERE id=:id"), {"id": room_id}).mappings().first()
            if not row: return None
            members = conn.execute(text("SELECT user_id FROM room_members WHERE room_id=:id AND status='active' ORDER BY joined_at"), {"id": room_id}).all()
            membership_rows = conn.execute(text("SELECT user_id,role,status,invited_by,joined_at,updated_at FROM room_members WHERE room_id=:id ORDER BY joined_at"), {"id": room_id}).mappings().all()
            invites = conn.execute(text("SELECT * FROM room_invites WHERE room_id=:id ORDER BY created_at DESC"), {"id": room_id}).mappings().all()
            art = conn.execute(text("SELECT ra.id,ra.media_id,ra.preset_key,ra.crop_json,ra.created_by,ra.created_at,ma.storage_key,ma.status AS media_status FROM room_art ra LEFT JOIN media_assets ma ON ma.id=ra.media_id WHERE ra.room_id=:id AND ra.active=1 ORDER BY ra.created_at DESC LIMIT 1"), {"id": room_id}).mappings().first()
        room = self._json_obj(row.get("metadata_json")); room.update({"id": row["id"], "owner_id": row["host_id"], "title": row["title"], "visibility": row["visibility"], "status": row["status"], "members": [str(item[0]) for item in members], "member_states": [dict(item) for item in membership_rows], "join_requests": room.get("join_requests", [])})
        if art:
            room["room_art"] = {**dict(art), "crop": self._json_obj(art.get("crop_json"))}
            public_base = os.getenv("S3_PUBLIC_BASE_URL", "").strip()
            if public_base and art.get("storage_key") and art.get("media_status") == "ready":
                room["room_art"]["media_url"] = public_base.rstrip("/") + "/" + str(art["storage_key"]).lstrip("/")
        if invites: room["invite_token"] = invites[0].get("invite_token")
        return room

    def user_has_running_room(self, user_id: str) -> bool:
        """Return whether the user is currently an active member of a live room."""
        with self.engine.connect() as conn:
            row = conn.execute(text("""
                SELECT 1
                FROM rooms r
                JOIN room_members rm ON rm.room_id = r.id
                WHERE rm.user_id=:user
                  AND rm.status='active'
                  AND r.status='hosted'
                  AND r.closed_at IS NULL
                LIMIT 1
            """), {"user": user_id}).first()
        return bool(row)

    def update_room(self, room_id: str, **changes: Any) -> dict[str, Any] | None:
        with self.engine.begin() as conn:
            row = conn.execute(text("SELECT metadata_json FROM rooms WHERE id=:id"), {"id": room_id}).mappings().first()
            if not row: return None
            metadata = self._json_obj(row.get("metadata_json")); metadata.update(changes)
            fields = {"id": room_id, "metadata": self._json(metadata)}
            conn.execute(text("UPDATE rooms SET title=COALESCE(:title,title),visibility=COALESCE(:visibility,visibility),status=COALESCE(:status,status),metadata_json=:metadata WHERE id=:id"), {**fields, "title": changes.get("title"), "visibility": changes.get("visibility"), "status": changes.get("status")})
        return self.get_room(room_id)

    def update_plan_schedule(self, plan_id: str, *, start_at: str | None, end_at: str | None, timezone_name: str) -> dict[str, Any] | None:
        with self.engine.begin() as conn:
            result = conn.execute(text("UPDATE plans SET start_at=:start_at,end_at=:end_at,timezone=:timezone WHERE id=:id"), {"id": plan_id, "start_at": start_at, "end_at": end_at, "timezone": timezone_name})
            if not result.rowcount:
                return None
        return self.get_plan(plan_id)

    def set_room_runtime(self, room_id: str, *, status: str | None = None, live_started_at: str | None = None, locked_at: str | None = None, closed_at: str | None = None) -> dict[str, Any] | None:
        with self.engine.begin() as conn:
            row = conn.execute(text("SELECT id FROM rooms WHERE id=:id"), {"id": room_id}).first()
            if not row:
                return None
            conn.execute(text("UPDATE rooms SET status=COALESCE(:status,status),live_started_at=COALESCE(:live_started_at,live_started_at),locked_at=COALESCE(:locked_at,locked_at),closed_at=COALESCE(:closed_at,closed_at) WHERE id=:id"), {"id": room_id, "status": status, "live_started_at": live_started_at, "locked_at": locked_at, "closed_at": closed_at})
        return self.get_room(room_id)

    def create_room_art(self, *, room_id: str, created_by: str, media_id: str | None, preset_key: str | None, crop: dict[str, Any] | None) -> dict[str, Any]:
        art_id = f"art-{uuid4().hex}"
        now = self._now().isoformat()
        with self.engine.begin() as conn:
            conn.execute(text("UPDATE room_art SET active=0 WHERE room_id=:room"), {"room": room_id})
            conn.execute(text("INSERT INTO room_art(id,room_id,media_id,preset_key,crop_json,created_by,created_at,active) VALUES (:id,:room,:media,:preset,:crop,:user,:created,1)"), {"id": art_id, "room": room_id, "media": media_id, "preset": preset_key, "crop": self._json(crop or {}), "user": created_by, "created": now})
            conn.execute(text("UPDATE rooms SET room_art_id=:art WHERE id=:room"), {"art": art_id, "room": room_id})
        return self.get_room_art(art_id) or {"id": art_id, "room_id": room_id, "media_id": media_id, "preset_key": preset_key, "crop": crop or {}, "created_by": created_by, "created_at": now}

    def get_room_art(self, art_id: str) -> dict[str, Any] | None:
        with self.engine.connect() as conn:
            row = conn.execute(text("SELECT id,room_id,media_id,preset_key,crop_json,created_by,created_at,active FROM room_art WHERE id=:id"), {"id": art_id}).mappings().first()
        if not row:
            return None
        return {**dict(row), "crop": self._json_obj(row.get("crop_json"))}

    def create_media_asset(self, *, media_id: str, owner_id: str, kind: str, storage_key: str, content_type: str, byte_size: int) -> dict[str, Any]:
        now = self._now().isoformat()
        with self.engine.begin() as conn:
            conn.execute(text("INSERT INTO media_assets(id,owner_id,kind,storage_key,content_type,byte_size,status,created_at) VALUES (:id,:owner,:kind,:key,:type,:size,'pending',:created)"), {"id": media_id, "owner": owner_id, "kind": kind, "key": storage_key, "type": content_type, "size": byte_size, "created": now})
        return {"id": media_id, "owner_id": owner_id, "kind": kind, "storage_key": storage_key, "content_type": content_type, "byte_size": byte_size, "status": "pending", "created_at": now}

    def get_media_asset(self, media_id: str) -> dict[str, Any] | None:
        with self.engine.connect() as conn:
            row = conn.execute(text("SELECT id,owner_id,kind,storage_key,content_type,byte_size,status,created_at,deleted_at FROM media_assets WHERE id=:id"), {"id": media_id}).mappings().first()
        return dict(row) if row else None

    def complete_media_asset(self, media_id: str, owner_id: str) -> dict[str, Any] | None:
        with self.engine.begin() as conn:
            result = conn.execute(text("UPDATE media_assets SET status='ready' WHERE id=:id AND owner_id=:owner AND status='pending'"), {"id": media_id, "owner": owner_id})
            if not result.rowcount:
                return None
        return self.get_media_asset(media_id)

    def delete_media_asset(self, media_id: str, owner_id: str) -> bool:
        with self.engine.begin() as conn:
            result = conn.execute(text("UPDATE media_assets SET status='deleted',deleted_at=:now WHERE id=:id AND owner_id=:owner AND status<>'deleted'"), {"id": media_id, "owner": owner_id, "now": self._now().isoformat()})
        return bool(result.rowcount)

    def add_member(self, room_id: str, user_id: str, role: str = "member", *, status: str = "active", invited_by: str | None = None) -> dict[str, Any] | None:
        if status not in ROOM_MEMBER_INVITE_STATES:
            raise ValueError("invalid room membership status")
        self.ensure_user(user_id)
        with self.engine.begin() as conn:
            existing = conn.execute(text("SELECT status FROM room_members WHERE room_id=:room AND user_id=:user"), {"room": room_id, "user": user_id}).mappings().first()
            now = self._now().isoformat()
            if not existing:
                conn.execute(text("INSERT INTO room_members(room_id,user_id,role,joined_at,status,invited_by,updated_at) VALUES (:room,:user,:role,:now,:status,:invited_by,:now)"), {"room": room_id, "user": user_id, "role": role, "now": now, "status": status, "invited_by": invited_by})
            else:
                conn.execute(text("UPDATE room_members SET role=:role,status=:status,invited_by=COALESCE(:invited_by,invited_by),updated_at=:now WHERE room_id=:room AND user_id=:user"), {"room": room_id, "user": user_id, "role": role, "status": status, "invited_by": invited_by, "now": now})
        return self.get_room(room_id)

    def transition_member(self, room_id: str, user_id: str, status: str) -> dict[str, Any] | None:
        if status not in ROOM_MEMBER_INVITE_STATES:
            raise ValueError("invalid room membership status")
        with self.engine.begin() as conn:
            row = conn.execute(text("SELECT room_id,user_id,role,status,invited_by,joined_at FROM room_members WHERE room_id=:room AND user_id=:user"), {"room": room_id, "user": user_id}).mappings().first()
            if not row:
                return None
            current = str(row["status"] or "active")
            allowed = {"invited": {"accepted", "declined", "removed"}, "requested": {"accepted", "declined", "removed"}, "accepted": {"active", "removed"}, "active": {"removed"}, "declined": {"requested", "invited", "removed"}, "removed": {"invited", "requested"}}
            if status != current and status not in allowed.get(current, set()):
                raise ValueError(f"invalid membership transition: {current} -> {status}")
            now = self._now().isoformat()
            conn.execute(text("UPDATE room_members SET status=:status,updated_at=:now WHERE room_id=:room AND user_id=:user"), {"room": room_id, "user": user_id, "status": status, "now": now})
            result = dict(row); result.update({"status": status, "updated_at": now})
        return result

    def create_invite(self, room_id: str, created_by: str, token: str, expires_at: str | None) -> dict[str, Any]:
        invite_id = new_id = uuid4().hex
        with self.engine.begin() as conn:
            conn.execute(text("INSERT INTO room_invites(invite_id,room_id,invite_token,created_by,expires_at,created_at) VALUES (:id,:room,:token,:user,:expires,:now)"), {"id": invite_id, "room": room_id, "token": token, "user": created_by, "expires": expires_at, "now": self._now().isoformat()})
        return {"id": invite_id, "room_id": room_id, "invite_token": token, "expires_at": expires_at}

    def room_for_invite(self, token: str) -> dict[str, Any] | None:
        with self.engine.connect() as conn:
            row = conn.execute(text("SELECT room_id,expires_at,used_by FROM room_invites WHERE invite_token=:token"), {"token": token}).mappings().first()
        if not row or row.get("used_by"): return None
        if row.get("expires_at"):
            try:
                if datetime.fromisoformat(str(row["expires_at"])) <= self._now(): return None
            except ValueError: return None
        return self.get_room(str(row["room_id"]))

    def use_invite(self, token: str, user_id: str) -> dict[str, Any] | None:
        room = self.room_for_invite(token)
        if not room: return None
        with self.engine.begin() as conn:
            conn.execute(text("UPDATE room_invites SET used_by=:user WHERE invite_token=:token AND used_by IS NULL"), {"user": user_id, "token": token})
        return self.add_member(room["id"], user_id)

    def create_capsule(self, capsule: dict[str, Any]) -> dict[str, Any]:
        with self.engine.begin() as conn:
            conn.execute(text("INSERT INTO capsules(id,room_id,status,members) VALUES (:id,:room,:status,:members)"), {"id": capsule["id"], "room": capsule["room_id"], "status": capsule.get("status", "awaiting_approval"), "members": self._json(capsule.get("members", []))})
            for member in capsule.get("members", []):
                conn.execute(text("INSERT INTO capsules_members(capsule_id,user_id,approved) VALUES (:capsule,:user,0)"), {"capsule": capsule["id"], "user": member})
        return self.get_capsule(capsule["id"]) or capsule

    def add_join_request(self, request: dict[str, Any]) -> dict[str, Any]:
        self.ensure_user(request["member_id"])
        now = request.get("created_at") or self._now().isoformat()
        with self.engine.begin() as conn:
            conn.execute(text("INSERT INTO join_requests(id,room_id,user_id,status,note,invited_by,created_at,updated_at) VALUES (:id,:room,:user,:status,:note,:invited_by,:created_at,:created_at)"), {"id": request["id"], "room": request["room_id"], "user": request["member_id"], "status": request["status"], "note": request.get("note", ""), "invited_by": request.get("invited_by"), "created_at": now})
            member_params = {"room": request["room_id"], "user": request["member_id"], "now": now, "member_status": "invited" if request.get("invited_by") else "requested", "invited_by": request.get("invited_by")}
            exists = conn.execute(text("SELECT 1 FROM room_members WHERE room_id=:room AND user_id=:user"), member_params).first()
            if exists:
                conn.execute(text("UPDATE room_members SET status=:member_status,invited_by=:invited_by,updated_at=:now WHERE room_id=:room AND user_id=:user"), member_params)
            else:
                conn.execute(text("INSERT INTO room_members(room_id,user_id,role,joined_at,status,invited_by,updated_at) VALUES (:room,:user,'member',:now,:member_status,:invited_by,:now)"), member_params)
        return request

    def join_requests(self, room_id: str, status: str = "pending") -> list[dict[str, Any]]:
        with self.engine.connect() as conn:
            clause = "room_id=:room" if status == "all" else "room_id=:room AND status=:status"
            params = {"room": room_id, "status": status}
            rows = conn.execute(text(f"SELECT id,room_id,user_id,status,note,invited_by,created_at,updated_at FROM join_requests WHERE {clause} ORDER BY id"), params).mappings().all()
        return [{"id": row["id"], "room_id": row["room_id"], "member_id": row["user_id"], "status": row["status"], "note": row["note"], "invited_by": row.get("invited_by"), "created_at": row.get("created_at"), "updated_at": row.get("updated_at")} for row in rows]

    def decide_join_request(self, request_id: str, status: str) -> dict[str, Any] | None:
        with self.engine.begin() as conn:
            row = conn.execute(text("SELECT id,room_id,user_id,status,note,invited_by,created_at FROM join_requests WHERE id=:id"), {"id": request_id}).mappings().first()
            if not row: return None
            conn.execute(text("UPDATE join_requests SET status=:status,updated_at=:now WHERE id=:id"), {"id": request_id, "status": status, "now": self._now().isoformat()})
        result = {"id": row["id"], "room_id": row["room_id"], "member_id": row["user_id"], "status": status, "note": row["note"], "invited_by": row.get("invited_by"), "created_at": row.get("created_at")}
        self.transition_member(str(row["room_id"]), str(row["user_id"]), "accepted" if status == "accepted" else "declined")
        if status == "accepted": self.transition_member(str(row["room_id"]), str(row["user_id"]), "active")
        return result

    def get_capsule(self, capsule_id: str) -> dict[str, Any] | None:
        with self.engine.connect() as conn:
            row = conn.execute(text("SELECT * FROM capsules WHERE id=:id"), {"id": capsule_id}).mappings().first()
            if not row: return None
            members = conn.execute(text("SELECT user_id,approved FROM capsules_members WHERE capsule_id=:id"), {"id": capsule_id}).all()
        values = [str(item[0]) for item in members]
        approvals = {str(item[0]): bool(item[1]) for item in members}
        return {"id": row["id"], "room_id": row["room_id"], "status": row["status"], "members": values, "approvals": approvals}

    def approve_capsule(self, capsule_id: str, user_id: str, approved: bool) -> dict[str, Any] | None:
        with self.engine.begin() as conn:
            result = conn.execute(text("UPDATE capsules_members SET approved=:approved WHERE capsule_id=:capsule AND user_id=:user"), {"approved": int(approved), "capsule": capsule_id, "user": user_id})
            if not result.rowcount: return None
            pending = conn.execute(text("SELECT COUNT(*) FROM capsules_members WHERE capsule_id=:capsule AND approved=0"), {"capsule": capsule_id}).scalar()
            status = "approved" if int(pending or 0) == 0 else "awaiting_approval"
            conn.execute(text("UPDATE capsules SET status=:status WHERE id=:capsule"), {"status": status, "capsule": capsule_id})
        return self.get_capsule(capsule_id)

    def conversation_ids(self, user_id: str) -> list[str]:
        with self.engine.connect() as conn:
            rows = conn.execute(text("""
                SELECT DISTINCT c.id FROM conversations c
                LEFT JOIN room_members rm ON rm.room_id=c.room_id
                LEFT JOIN gatherings g ON g.conversation_id=c.id
                LEFT JOIN gathering_members gm ON gm.gathering_id=g.id
                WHERE rm.user_id=:user OR gm.user_id=:user
                UNION SELECT conversation_id FROM conversation_members WHERE user_id=:user
                ORDER BY id
            """), {"user": user_id}).all()
        return [str(row[0]) for row in rows]

    def conversation_member(self, conversation_id: str, user_id: str) -> bool:
        with self.engine.connect() as conn:
            return bool(conn.execute(text("""SELECT 1 FROM conversations c
                JOIN room_members rm ON rm.room_id=c.room_id
                WHERE c.id=:conversation AND rm.user_id=:user
                UNION SELECT 1 FROM conversations c
                JOIN gatherings g ON g.conversation_id=c.id
                JOIN gathering_members gm ON gm.gathering_id=g.id
                WHERE c.id=:conversation AND gm.user_id=:user"""), {"conversation": conversation_id, "user": user_id}).first())
            if conn.execute(text("SELECT 1 FROM conversation_members WHERE conversation_id=:conversation AND user_id=:user"), {"conversation": conversation_id, "user": user_id}).first():
                return True
            return False

    def conversation_room_members(self, conversation_id: str) -> tuple[str | None, list[str]]:
        with self.engine.connect() as conn:
            room_id = conn.execute(text("SELECT room_id FROM conversations WHERE id=:id"), {"id": conversation_id}).scalar()
            if not room_id:
                members = conn.execute(text("SELECT user_id FROM conversation_members WHERE conversation_id=:conversation ORDER BY user_id"), {"conversation": conversation_id}).all()
                return None, [str(row[0]) for row in members]
            members = conn.execute(text("SELECT user_id FROM room_members WHERE room_id=:room ORDER BY joined_at"), {"room": room_id}).all()
        return str(room_id), [str(row[0]) for row in members]

    def conversation_summary(self, conversation_id: str, user_id: str) -> dict[str, Any]:
        messages = self.conversation_messages(conversation_id)
        with self.engine.connect() as conn:
            unread = conn.execute(text("""SELECT COUNT(*) FROM messages m
                WHERE m.conversation_id=:conversation AND m.sender_id<>:user
                AND NOT EXISTS (SELECT 1 FROM message_receipts r WHERE r.message_id=m.id AND r.user_id=:user)"""), {"conversation": conversation_id, "user": user_id}).scalar()
        with self.engine.connect() as conn:
            title, kind = conn.execute(text("SELECT title,kind FROM conversations WHERE id=:id"), {"id": conversation_id}).first() or (None, "group")
        return {"id": conversation_id, "kind": str(kind or "group"), "title": str(title or conversation_id), "unread": int(unread or 0), "messages": messages}

    def create_direct_conversation(self, user_id: str, target_id: str, title: str) -> dict[str, Any]:
        conversation_id = f"conversation-direct-{uuid4().hex}"
        with self.engine.begin() as conn:
            conn.execute(text("INSERT INTO conversations(id,room_id,kind,title) VALUES (:id,NULL,'direct',:title)"), {"id": conversation_id, "title": title})
            conn.execute(text("INSERT INTO conversation_members(conversation_id,user_id) VALUES (:conversation,:user),(:conversation,:target)"), {"conversation": conversation_id, "user": user_id, "target": target_id})
        return self.conversation_summary(conversation_id, user_id)

    def toggle_room_like(self, room_id: str, user_id: str) -> dict[str, Any]:
        with self.engine.begin() as conn:
            existing = conn.execute(text("SELECT 1 FROM room_likes WHERE room_id=:room AND user_id=:user"), {"room": room_id, "user": user_id}).first()
            if existing:
                conn.execute(text("DELETE FROM room_likes WHERE room_id=:room AND user_id=:user"), {"room": room_id, "user": user_id})
                liked = False
            else:
                conn.execute(text("INSERT INTO room_likes(room_id,user_id,created_at) VALUES (:room,:user,:created)"), {"room": room_id, "user": user_id, "created": self._now().isoformat()})
                liked = True
            count = conn.execute(text("SELECT COUNT(*) FROM room_likes WHERE room_id=:room"), {"room": room_id}).scalar()
        return {"room_id": room_id, "liked": liked, "likes": int(count or 0)}

    def room_activity(self, room_id: str) -> dict[str, int]:
        with self.engine.connect() as conn:
            joins = conn.execute(text("SELECT COUNT(*) FROM join_requests WHERE room_id=:room AND status='pending'"), {"room": room_id}).scalar()
            messages = conn.execute(text("SELECT COUNT(*) FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE c.room_id=:room"), {"room": room_id}).scalar()
            likes = conn.execute(text("SELECT COUNT(*) FROM room_likes WHERE room_id=:room"), {"room": room_id}).scalar()
        return {"join_requests": int(joins or 0), "messages": int(messages or 0), "likes": int(likes or 0)}

    def add_room_proposal(self, proposal: dict[str, Any]) -> dict[str, Any]:
        with self.engine.begin() as conn:
            conn.execute(text("INSERT INTO room_proposals(id,room_id,proposer_id,kind,payload,status,created_at) VALUES (:id,:room,:user,:kind,:payload,'pending',:created)"), {"id": proposal["id"], "room": proposal["room_id"], "user": proposal["proposer_id"], "kind": proposal["kind"], "payload": self._json(proposal.get("payload", {})), "created": proposal["created_at"]})
        return proposal

    def room_proposals(self, room_id: str, status: str = "all") -> list[dict[str, Any]]:
        clause = "" if status == "all" else " AND status=:status"
        params = {"room": room_id, "status": status}
        with self.engine.connect() as conn:
            rows = conn.execute(text(f"SELECT id,room_id,proposer_id,kind,payload,status,created_at FROM room_proposals WHERE room_id=:room{clause} ORDER BY created_at DESC"), params).mappings().all()
        return [{**dict(row), "payload": self._json_obj(row["payload"])} for row in rows]

    def decide_room_proposal(self, proposal_id: str, status: str, room_id: str | None = None) -> dict[str, Any] | None:
        with self.engine.begin() as conn:
            clause = " AND room_id=:room" if room_id else ""
            params = {"status": status, "id": proposal_id, "room": room_id}
            result = conn.execute(text(f"UPDATE room_proposals SET status=:status WHERE id=:id{clause}"), params)
            if not result.rowcount:
                return None
        with self.engine.connect() as conn:
            row = conn.execute(text("SELECT id,room_id,proposer_id,kind,payload,status,created_at FROM room_proposals WHERE id=:id"), {"id": proposal_id}).mappings().first()
        return {**dict(row), "payload": self._json_obj(row["payload"])} if row else None

    def save_room_presence(self, room_id: str, user_id: str, stop_index: int, relative_offset: float) -> dict[str, Any]:
        now = self._now().isoformat()
        with self.engine.begin() as conn:
            params = {"room": room_id, "user": user_id, "stop": stop_index, "offset": relative_offset, "updated": now}
            exists = conn.execute(text("SELECT 1 FROM room_presence WHERE room_id=:room AND user_id=:user"), params).first()
            if exists:
                conn.execute(text("UPDATE room_presence SET stop_index=:stop,relative_offset=:offset,updated_at=:updated WHERE room_id=:room AND user_id=:user"), params)
            else:
                conn.execute(text("INSERT INTO room_presence(room_id,user_id,stop_index,relative_offset,updated_at) VALUES (:room,:user,:stop,:offset,:updated)"), params)
        return {"room_id": room_id, "user_id": user_id, "stop_index": stop_index, "relative_offset": relative_offset, "updated_at": now}

    def room_trajectory(self, room_id: str) -> list[dict[str, Any]]:
        with self.engine.connect() as conn:
            rows = conn.execute(text("SELECT rp.user_id,rp.stop_index,rp.relative_offset,rp.updated_at,COALESCE(p.display_name,rp.user_id) AS user_name,p.avatar_url FROM room_presence rp LEFT JOIN profiles p ON p.user_id=rp.user_id WHERE rp.room_id=:room ORDER BY rp.user_id"), {"room": room_id}).mappings().all()
        return [dict(row) for row in rows]

    def conversation_messages(self, conversation_id: str) -> list[dict[str, Any]]:
        if not self.available:
            return []
        with self.Session() as session:
            rows = session.scalars(select(Message).where(Message.conversation_id == conversation_id).order_by(Message.created_at.asc())).all()
            return [{"id": row.id, "conversation_id": row.conversation_id, "sender_id": row.sender_id, "body": row.body, "created_at": row.created_at.isoformat() if row.created_at else None, "read": False} for row in rows]

    def add_message(self, *, message_id: str, conversation_id: str, sender_id: str, body: str) -> dict[str, Any]:
        self.ensure_user(sender_id)
        with self.Session.begin() as session:
            conversation = session.get(Conversation, conversation_id)
            if not conversation:
                raise ValueError("Conversation not found")
            row = Message(id=message_id, conversation_id=conversation_id, sender_id=sender_id, body=body)
            session.add(row)
        return {"id": message_id, "conversation_id": conversation_id, "sender_id": sender_id, "body": body, "created_at": self._now().isoformat(), "read": False}

    def mark_conversation_read(self, conversation_id: str, user_id: str) -> int:
        now = self._now().isoformat()
        with self.engine.begin() as conn:
            rows = conn.execute(text("SELECT id FROM messages WHERE conversation_id=:conversation_id AND sender_id<>:user"), {"conversation_id": conversation_id, "user": user_id}).all()
            for row in rows:
                params = {"message": row[0], "user": user_id, "now": now}
                if conn.execute(text("SELECT 1 FROM message_receipts WHERE message_id=:message AND user_id=:user"), params).first():
                    conn.execute(text("UPDATE message_receipts SET read_at=:now WHERE message_id=:message AND user_id=:user"), params)
                else:
                    conn.execute(text("INSERT INTO message_receipts(message_id,user_id,read_at) VALUES (:message,:user,:now)"), params)
        return len(rows)

    def list_notifications(self, user_id: str, unread_only: bool = False) -> list[dict[str, Any]]:
        if not self.available:
            return []
        with self.Session() as session:
            query = select(Notification).where(Notification.user_id == user_id).order_by(Notification.id.desc())
            if unread_only:
                query = query.where(Notification.read.is_(False))
            rows = session.scalars(query).all()
            return [{"id": row.id, "user_id": row.user_id, "kind": row.kind, **(row.payload or {}), "read": bool(row.read), "created_at": row.created_at, "read_at": row.read_at} for row in rows]

    def add_notification(self, *, notification_id: str, user_id: str, kind: str, payload: dict[str, Any]) -> dict[str, Any]:
        self.ensure_user(user_id)
        with self.Session.begin() as session:
            session.add(Notification(id=notification_id, user_id=user_id, kind=kind, payload=payload, read=False, created_at=self._now().isoformat()))
        return {"id": notification_id, "user_id": user_id, "kind": kind, **payload, "read": False, "created_at": self._now().isoformat(), "read_at": None}

    def mark_notification_read(self, notification_id: str, user_id: str) -> bool:
        with self.Session.begin() as session:
            row = session.get(Notification, notification_id)
            if not row or row.user_id != user_id:
                return False
            row.read = True
            row.read_at = self._now().isoformat()
            with self.engine.begin() as conn:
                params = {"notification": notification_id, "user": user_id, "now": self._now().isoformat()}
                if conn.execute(text("SELECT 1 FROM notification_reads WHERE notification_id=:notification AND user_id=:user"), params).first():
                    conn.execute(text("UPDATE notification_reads SET read_at=:now WHERE notification_id=:notification AND user_id=:user"), params)
                else:
                    conn.execute(text("INSERT INTO notification_reads(notification_id,user_id,read_at) VALUES (:notification,:user,:now)"), params)
            return True

    def add_report(self, *, report_id: str, reporter_id: str, target_id: str, reason: str) -> dict[str, Any]:
        self.ensure_user(reporter_id)
        with self.Session.begin() as session:
            session.add(Report(id=report_id, reporter_id=reporter_id, target_id=target_id, reason=reason, status="received"))
        return {"id": report_id, "reporter_id": reporter_id, "target_id": target_id, "reason": reason, "status": "received", "created_at": self._now().isoformat()}

    def list_reports(self, status: str | None = None) -> list[dict[str, Any]]:
        with self.Session() as session:
            query = select(Report).order_by(Report.id.desc())
            if status:
                query = query.where(Report.status == status)
            rows = session.scalars(query).all()
            return [{"id": row.id, "reporter_id": row.reporter_id, "target_id": row.target_id, "reason": row.reason, "status": row.status} for row in rows]

    def update_report(self, report_id: str, status: str) -> bool:
        with self.Session.begin() as session:
            row = session.get(Report, report_id)
            if not row:
                return False
            row.status = status
            return True

    def list_saved_venues(self, user_id: str) -> list[str]:
        with self.engine.connect() as conn:
            rows = conn.execute(text("SELECT venue_id FROM saved_venues WHERE user_id=:user ORDER BY created_at DESC"), {"user": user_id}).all()
        return [str(row[0]) for row in rows]

    def save_venue(self, user_id: str, venue_id: str) -> list[str]:
        with self.engine.begin() as conn:
            params = {"user": user_id, "venue": venue_id, "now": self._now().isoformat()}
            if not conn.execute(text("SELECT 1 FROM saved_venues WHERE user_id=:user AND venue_id=:venue"), params).first():
                conn.execute(text("INSERT INTO saved_venues(user_id,venue_id,created_at) VALUES (:user,:venue,:now)"), params)
        return self.list_saved_venues(user_id)

    def unsave_venue(self, user_id: str, venue_id: str) -> list[str]:
        with self.engine.begin() as conn:
            conn.execute(text("DELETE FROM saved_venues WHERE user_id=:user AND venue_id=:venue"), {"user": user_id, "venue": venue_id})
        return self.list_saved_venues(user_id)

    def create_story(self, story: dict[str, Any]) -> dict[str, Any]:
        with self.engine.begin() as conn:
            conn.execute(text("""INSERT INTO stories(id,author_id,media_url,media_type,caption,visibility,created_at,expires_at)
                VALUES (:id,:author,:url,:type,:caption,:visibility,:created,:expires)"""), story)
        return {
            "id": story["id"], "author_id": story["author"], "media_url": story["url"],
            "media_type": story["type"], "caption": story["caption"],
            "visibility": story["visibility"], "created_at": story["created"], "expires_at": story["expires"],
        }

    def list_stories(self, user_id: str) -> list[dict[str, Any]]:
        now = self._now().isoformat()
        with self.engine.begin() as conn:
            conn.execute(text("DELETE FROM stories WHERE expires_at <= :now"), {"now": now})
            rows = conn.execute(text("""SELECT s.*, COALESCE(NULLIF(p.display_name,''), s.author_id) AS author_name
                FROM stories s LEFT JOIN profiles p ON p.user_id=s.author_id
                WHERE s.expires_at > :now AND (s.author_id=:user OR s.visibility='everyone' OR s.visibility='friends')
                ORDER BY s.created_at DESC"""), {"now": now, "user": user_id}).mappings().all()
        return [dict(row) for row in rows]

    def delete_story(self, story_id: str, user_id: str) -> bool:
        with self.engine.begin() as conn:
            result = conn.execute(text("DELETE FROM stories WHERE id=:id AND author_id=:author"), {"id": story_id, "author": user_id})
        return bool(result.rowcount)

    def create_post(self, post: dict[str, Any], media: list[dict[str, Any]]) -> dict[str, Any]:
        with self.engine.begin() as conn:
            conn.execute(text("INSERT INTO posts(id,author_id,room_id,title,caption,visibility,sealed,created_at) VALUES (:id,:author_id,:room_id,:title,:caption,:visibility,:sealed,:created_at)"), post)
            for item in media:
                conn.execute(text("INSERT INTO post_media(id,post_id,media_url,sort_order) VALUES (:id,:post_id,:media_url,:sort_order)"), item)
        return self.get_post(post["id"], post["author_id"]) or post

    def get_post(self, post_id: str, user_id: str) -> dict[str, Any] | None:
        with self.engine.connect() as conn:
            row = conn.execute(text("SELECT p.*, COALESCE(NULLIF(pr.display_name,''),p.author_id) AS author_name, (SELECT COUNT(*) FROM post_likes l WHERE l.post_id=p.id) AS likes, (SELECT COUNT(*) FROM post_comments c WHERE c.post_id=p.id AND c.deleted=0) AS comments, EXISTS(SELECT 1 FROM post_likes l WHERE l.post_id=p.id AND l.user_id=:user) AS liked FROM posts p LEFT JOIN profiles pr ON pr.user_id=p.author_id WHERE p.id=:id"), {"id": post_id, "user": user_id}).mappings().first()
            if not row: return None
            media = conn.execute(text("SELECT id,media_url,sort_order FROM post_media WHERE post_id=:id ORDER BY sort_order,id"), {"id": post_id}).mappings().all()
        result = dict(row)
        result["media"] = [dict(item) for item in media]
        # SQLite returns INTEGER booleans as 0/1 while MySQL may return a
        # native boolean. Keep the API contract stable across local and
        # production-backed environments.
        result["sealed"] = bool(result.get("sealed"))
        result["liked"] = bool(result.get("liked"))
        return result

    def list_posts(self, user_id: str, older: bool = False) -> list[dict[str, Any]]:
        with self.engine.connect() as conn:
            rows = conn.execute(text("SELECT p.id FROM posts p WHERE p.visibility IN ('friends','everyone') ORDER BY p.created_at DESC LIMIT :limit OFFSET :offset"), {"limit": 20, "offset": 20 if older else 0}).all()
        return [item for row in rows if (item := self.get_post(str(row[0]), user_id))]

    def toggle_post_like(self, post_id: str, user_id: str) -> dict[str, Any]:
        with self.engine.begin() as conn:
            params = {"post": post_id, "user": user_id, "now": self._now().isoformat()}
            exists = conn.execute(text("SELECT 1 FROM post_likes WHERE post_id=:post AND user_id=:user"), params).first()
            if exists: conn.execute(text("DELETE FROM post_likes WHERE post_id=:post AND user_id=:user"), params); liked = False
            else: conn.execute(text("INSERT INTO post_likes(post_id,user_id,created_at) VALUES (:post,:user,:now)"), params); liked = True
            count = conn.execute(text("SELECT COUNT(*) FROM post_likes WHERE post_id=:post"), params).scalar() or 0
        return {"post_id": post_id, "liked": liked, "likes": int(count)}

    def add_post_comment(self, comment: dict[str, Any]) -> dict[str, Any]:
        with self.engine.begin() as conn: conn.execute(text("INSERT INTO post_comments(id,post_id,user_id,body,created_at) VALUES (:id,:post_id,:user_id,:body,:created_at)"), comment)
        return comment

    def list_post_comments(self, post_id: str) -> list[dict[str, Any]]:
        with self.engine.connect() as conn: rows = conn.execute(text("SELECT c.*, COALESCE(NULLIF(p.display_name,''),c.user_id) AS user_name FROM post_comments c LEFT JOIN profiles p ON p.user_id=c.user_id WHERE c.post_id=:post AND c.deleted=0 ORDER BY c.created_at ASC"), {"post": post_id}).mappings().all()
        return [dict(row) for row in rows]

    def delete_post_comment(self, comment_id: str, user_id: str) -> bool:
        with self.engine.begin() as conn: result = conn.execute(text("UPDATE post_comments SET deleted=1 WHERE id=:id AND user_id=:user"), {"id": comment_id, "user": user_id})
        return bool(result.rowcount)

    def mute_user(self, user_id: str, target_id: str) -> None:
        with self.engine.begin() as conn:
            insert = "INSERT IGNORE" if conn.dialect.name in {"mysql", "mariadb"} else "INSERT OR IGNORE"
            conn.execute(text(f"{insert} INTO muted_users(user_id,target_id,created_at) VALUES (:user,:target,:now)"), {"user": user_id, "target": target_id, "now": self._now().isoformat()})

    def unmute_user(self, user_id: str, target_id: str) -> None:
        with self.engine.begin() as conn: conn.execute(text("DELETE FROM muted_users WHERE user_id=:user AND target_id=:target"), {"user": user_id, "target": target_id})

    def muted_users(self, user_id: str) -> list[str]:
        with self.engine.connect() as conn: rows = conn.execute(text("SELECT target_id FROM muted_users WHERE user_id=:user ORDER BY target_id"), {"user": user_id}).all()
        return [str(row[0]) for row in rows]

    def get_room_music(self, room_id: str) -> dict[str, Any] | None:
        with self.engine.connect() as conn:
            row = conn.execute(text("SELECT * FROM room_music WHERE room_id=:room"), {"room": room_id}).mappings().first()
        return dict(row) if row else None

    def set_room_music(self, room_id: str, track: dict[str, Any]) -> dict[str, Any]:
        with self.engine.begin() as conn:
            params = {**track, "room": room_id, "now": self._now().isoformat()}
            if conn.execute(text("SELECT 1 FROM room_music WHERE room_id=:room"), params).first():
                conn.execute(text("UPDATE room_music SET track_id=:track_id,title=:title,artist=:artist,updated_by=:updated_by,updated_at=:now WHERE room_id=:room"), params)
            else:
                conn.execute(text("INSERT INTO room_music(room_id,track_id,title,artist,updated_by,updated_at) VALUES (:room,:track_id,:title,:artist,:updated_by,:now)"), params)
        return self.get_room_music(room_id) or {"room_id": room_id, **track}

