import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Optional: uncomment to enable Firebase Analytics for user/login monitoring
// import { getAnalytics } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-analytics.js";

// Replace with your project's Firebase Console configuration
const firebaseConfig = {
  apiKey: "AIzaSyAUY5xhYednim7ApSmR38LBhfsz-IV8nfw",
  authDomain: "pleasure-hub-504018.firebaseapp.com",
  projectId: "pleasure-hub-504018",
  storageBucket: "pleasure-hub-504018.firebasestorage.app",
  messagingSenderId: "185612219987",
  appId: "1:185612219987:web:77af536c8c684cb4ddb8a6",
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();
// const analytics = getAnalytics(app);

googleProvider.setCustomParameters({
  prompt: "select_account",
});

export { app,db,auth, googleProvider };
