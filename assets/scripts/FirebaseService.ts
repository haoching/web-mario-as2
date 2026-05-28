import FIREBASE_CONFIG from "./FirebaseConfig";

/**
 * FirebaseService — singleton wrapper for Firebase compat SDK (CDN-loaded).
 * Provides auth, Firestore save/restore, and leaderboard operations.
 * All methods fail gracefully if Firebase is unavailable.
 */

export interface CheckpointData {
    levelId: string;
    mapVersion: number;
    lives: number;
    score: number;
    timer: number;
    playerX: number;
    playerY: number;
    isBig: boolean;
    savedAt: number;
}

export interface LeaderboardEntry {
    uid: string;
    displayName: string;
    bestScore: number;
}

export interface UserData {
    uid: string;
    email: string;
    displayName: string;
    bestScore: number;
    lastScore: number;
    unlockedLevel: number;
    checkpoint: CheckpointData | null;
    updatedAt: number;
}

class FirebaseService {
    private static _instance: FirebaseService = null;
    private _ready: boolean = false;
    private _initPromise: Promise<boolean> = null;
    private _fb: any = null;   // window.firebase
    private _auth: any = null;
    private _db: any = null;

    static get instance(): FirebaseService {
        if (!FirebaseService._instance) {
            FirebaseService._instance = new FirebaseService();
        }
        return FirebaseService._instance;
    }

    get ready(): boolean { return this._ready; }

    /** Initialize Firebase — call once at app start, safe to call multiple times. */
    init(): Promise<boolean> {
        if (this._initPromise) return this._initPromise;
        this._initPromise = this._doInit();
        return this._initPromise;
    }

    private async _doInit(): Promise<boolean> {
        try {
            await this._loadScript("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
            await this._loadScript("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js");
            await this._loadScript("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js");

            const fb = (window as any).firebase;
            if (!fb) throw new Error("firebase global not found after script load");

            if (!fb.apps || fb.apps.length === 0) {
                fb.initializeApp(FIREBASE_CONFIG);
            }

            this._fb = fb;
            this._auth = fb.auth();
            this._db = fb.firestore();
            this._ready = true;
            console.log("[FirebaseService] initialized OK");
            return true;
        } catch (e) {
            console.warn("[FirebaseService] init failed:", e);
            this._ready = false;
            return false;
        }
    }

    private _loadScript(url: string): Promise<void> {
        return new Promise((resolve, reject) => {
            // Skip if already loaded
            const existing = document.querySelector('script[src="' + url + '"]');
            if (existing) { resolve(); return; }

            const script = document.createElement("script");
            script.src = url;
            script.onload = () => resolve();
            script.onerror = () => reject(new Error("Failed to load " + url));
            document.head.appendChild(script);
        });
    }

    // ──────────────────── Auth ────────────────────

    currentUser(): any {
        if (!this._ready || !this._auth) return null;
        return this._auth.currentUser;
    }

    currentEmail(): string {
        const u = this.currentUser();
        return u ? (u.email || "") : "";
    }

    currentUid(): string {
        const u = this.currentUser();
        return u ? (u.uid || "") : "";
    }

    async signUp(email: string, password: string): Promise<void> {
        if (!this._ready) throw new Error("Firebase not ready");
        await this._auth.createUserWithEmailAndPassword(email, password);
    }

    async login(email: string, password: string): Promise<void> {
        if (!this._ready) throw new Error("Firebase not ready");
        await this._auth.signInWithEmailAndPassword(email, password);
    }

    async logout(): Promise<void> {
        if (!this._ready) return;
        await this._auth.signOut();
    }

    /** Register a callback for auth state changes. Returns unsubscribe function. */
    onAuthChanged(callback: (user: any) => void): () => void {
        if (!this._ready || !this._auth) return () => {};
        return this._auth.onAuthStateChanged(callback);
    }

    // ──────────────────── Firestore: User / Checkpoint ────────────────────

    async saveProgress(checkpoint: CheckpointData): Promise<void> {
        const uid = this.currentUid();
        if (!this._ready || !uid) return;
        try {
            const ref = this._db.collection("users").doc(uid);
            await ref.set({
                uid: uid,
                email: this.currentEmail(),
                displayName: this._displayName(),
                checkpoint: checkpoint,
                updatedAt: Date.now()
            }, { merge: true });
        } catch (e) {
            console.warn("[FirebaseService] saveProgress error:", e);
        }
    }

    async loadProgress(): Promise<UserData | null> {
        const uid = this.currentUid();
        if (!this._ready || !uid) return null;
        try {
            const snap = await this._db.collection("users").doc(uid).get();
            if (!snap.exists) return null;
            return snap.data() as UserData;
        } catch (e) {
            console.warn("[FirebaseService] loadProgress error:", e);
            return null;
        }
    }

    async clearCheckpoint(): Promise<void> {
        const uid = this.currentUid();
        if (!this._ready || !uid) return;
        try {
            const fb = this._fb;
            await this._db.collection("users").doc(uid).update({
                checkpoint: fb.firestore.FieldValue.delete(),
                updatedAt: Date.now()
            });
        } catch (e) {
            console.warn("[FirebaseService] clearCheckpoint error:", e);
        }
    }

    // ──────────────────── Firestore: Leaderboard ────────────────────

    /** Submit score. Only overwrites if higher than existing best. */
    async submitLeaderboardScore(score: number): Promise<boolean> {
        const uid = this.currentUid();
        if (!this._ready || !uid || score < 0) return false;
        try {
            const ref = this._db.collection("leaderboard").doc(uid);
            const snap = await ref.get();
            const existing = snap.exists ? (snap.data().bestScore || 0) : 0;
            const isNewRecord = score > existing;

            if (isNewRecord) {
                await ref.set({
                    uid: uid,
                    displayName: this._displayName(),
                    bestScore: score,
                    updatedAt: Date.now()
                });
            }

            // Also update user doc bestScore / lastScore
            const userRef = this._db.collection("users").doc(uid);
            const updateData: any = { lastScore: score, updatedAt: Date.now() };
            if (isNewRecord) updateData.bestScore = score;
            await userRef.set(updateData, { merge: true });

            return isNewRecord;
        } catch (e) {
            console.warn("[FirebaseService] submitLeaderboardScore error:", e);
            return false;
        }
    }

    async loadLeaderboardTop10(): Promise<LeaderboardEntry[]> {
        if (!this._ready) return [];
        try {
            const snap = await this._db.collection("leaderboard")
                .orderBy("bestScore", "desc")
                .limit(10)
                .get();
            const result: LeaderboardEntry[] = [];
            snap.forEach((doc: any) => {
                const d = doc.data();
                result.push({
                    uid: d.uid || doc.id,
                    displayName: d.displayName || "???",
                    bestScore: d.bestScore || 0
                });
            });
            return result;
        } catch (e) {
            console.warn("[FirebaseService] loadLeaderboardTop10 error:", e);
            return [];
        }
    }

    async loadBestScore(): Promise<number> {
        const uid = this.currentUid();
        if (!this._ready || !uid) return 0;
        try {
            const snap = await this._db.collection("users").doc(uid).get();
            if (!snap.exists) return 0;
            return snap.data().bestScore || 0;
        } catch (e) {
            return 0;
        }
    }

    // ──────────────────── Helpers ────────────────────

    private _displayName(): string {
        const email = this.currentEmail();
        if (!email) return "Player";
        // Use part before @ as display name, don't expose full email
        return email.split("@")[0] || "Player";
    }

    /** Convert Firebase auth error codes to readable messages. */
    static friendlyError(error: any): string {
        const code = error && error.code ? error.code : "";
        switch (code) {
            case "auth/email-already-in-use": return "Email already registered.";
            case "auth/invalid-email": return "Invalid email format.";
            case "auth/weak-password": return "Password too short (min 6).";
            case "auth/user-not-found": return "No account with this email.";
            case "auth/wrong-password": return "Incorrect password.";
            case "auth/too-many-requests": return "Too many attempts. Try later.";
            case "auth/invalid-credential": return "Invalid email or password.";
            case "auth/network-request-failed": return "Network error.";
            default: return error && error.message ? error.message : "Unknown error.";
        }
    }
}

export default FirebaseService;
