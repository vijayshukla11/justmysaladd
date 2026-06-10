import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const storage = getStorage(app);

export const googleAuthProvider = new GoogleAuthProvider();
// Add Google Forms scopes so the admin can fetch real-time form data
googleAuthProvider.addScope('https://www.googleapis.com/auth/forms.body.readonly');
googleAuthProvider.addScope('https://www.googleapis.com/auth/forms.responses.readonly');
