import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getDatabase } from "firebase/database";
import firebaseConfig from "../firebase-applet-config.json";

// Initialize Firebase App
const app = initializeApp(firebaseConfig);

// Initialize Firebase Services
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const rtdb = getDatabase(app, `https://${firebaseConfig.projectId}-default-rtdb.firebaseio.com/`);

console.log("[Firebase Config] Successfully initialized Firestore, Auth, and RTDB for project:", firebaseConfig.projectId);
