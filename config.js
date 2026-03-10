// config.js
const firebaseConfig = {
  apiKey: "AIzaSyA4KEpEa9I55ipp_W1XBBdG6LXW2AJemkE",
  authDomain: "prsyar-copy.firebaseapp.com",
  projectId: "prsyar-copy",
  storageBucket: "prsyar-copy.firebasestorage.app",
  messagingSenderId: "787433732017",
  appId: "1:787433732017:web:bd53dd5c327ca22f30af90"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const auth = firebase.auth();