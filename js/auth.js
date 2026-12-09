import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  sendPasswordResetEmail,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { auth, googleProvider } from "./firebase-config.js";

const REDIRECT_URL = "./src/genderquery.html";

let authMode = "login"; // "login" | "register"

const form = document.getElementById("auth-form");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const rememberMeInput = document.getElementById("remember-me");
const togglePasswordBtn = document.getElementById("toggle-password");
const googleSignInBtn = document.getElementById("google-signin-btn");
const forgotLink = document.getElementById("forgot-link");

const emailError = document.getElementById("email-error");
const passwordError = document.getElementById("password-error");
const formStatus = document.getElementById("form-status");

const formTitle = document.getElementById("form-title");
const formSubtitle = document.getElementById("form-subtitle");
const submitBtn = document.getElementById("submit-btn");
const switchPrompt = document.getElementById("switch-prompt");
const switchModeBtn = document.getElementById("switch-mode-btn");

const ruleElements = {
  length: document.getElementById("rule-length"),
  upper: document.getElementById("rule-upper"),
  lower: document.getElementById("rule-lower"),
  number: document.getElementById("rule-number"),
  special: document.getElementById("rule-special"),
};

onAuthStateChanged(auth, (user) => {
  if (user) {
    console.info("DeepSi authenticated user:", {
      uid: user.uid,
      email: user.email,
      provider: user.providerData[0]?.providerId || "password",
    });
  }
});

function clearMessages() {
  emailError.textContent = "";
  passwordError.textContent = "";
  formStatus.textContent = "";
  formStatus.className = "form-status";
}

function setStatus(message, type) {
  formStatus.textContent = message;
  formStatus.className = `form-status ${type}`;
}

function evaluatePasswordRules(password) {
  const checks = {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    number: /[0-9]/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  };

  Object.entries(checks).forEach(([key, passed]) => {
    ruleElements[key].dataset.valid = String(passed);
  });

  return Object.values(checks).every(Boolean);
}

function validateInputs(email, password) {
  let isValid = true;
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!email) {
    emailError.textContent = "Email is required.";
    isValid = false;
  } else if (!emailPattern.test(email)) {
    emailError.textContent = "Enter a valid email address.";
    isValid = false;
  }

  if (!password) {
    passwordError.textContent = "Password is required.";
    isValid = false;
  } else if (authMode === "register" && !evaluatePasswordRules(password)) {
    passwordError.textContent = "Please meet all password requirements above.";
    isValid = false;
  }

  return isValid;
}

function mapFirebaseError(error) {
  const errorMap = {
    "auth/invalid-credential": "Incorrect email or password.",
    "auth/user-not-found": "No account found with this email.",
    "auth/wrong-password": "Incorrect password.",
    "auth/email-already-in-use": "An account with this email already exists.",
    "auth/weak-password": "Password does not meet security requirements.",
    "auth/popup-closed-by-user": "Google sign-in popup was closed before completing.",
    "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
  };

  return errorMap[error.code] || error.message || "Authentication failed.";
}

function setLoadingState(isLoading) {
  submitBtn.disabled = isLoading;
  googleSignInBtn.disabled = isLoading;
  if (isLoading) {
    submitBtn.textContent = authMode === "login" ? "Logging in..." : "Creating account...";
  } else {
    submitBtn.textContent = authMode === "login" ? "Log In" : "Sign Up";
  }
}

function toggleMode() {
  authMode = authMode === "login" ? "register" : "login";
  clearMessages();

  if (authMode === "login") {
    formTitle.textContent = "Welcome back";
    formSubtitle.textContent = "Sign in to continue your conversations.";
    submitBtn.textContent = "Log In";
    switchPrompt.textContent = "New to DeepSi?";
    switchModeBtn.textContent = "Create an account";
    passwordInput.autocomplete = "current-password";
  } else {
    formTitle.textContent = "Create your DeepSi account";
    formSubtitle.textContent = "Start chatting, researching, and collaborating with AI.";
    submitBtn.textContent = "Sign Up";
    switchPrompt.textContent = "Already have an account?";
    switchModeBtn.textContent = "Log in";
    passwordInput.autocomplete = "new-password";
  }
}

async function handleGoogleSignIn() {
  clearMessages();
  setLoadingState(true);

  try {
    const persistence = rememberMeInput.checked
      ? browserLocalPersistence
      : browserSessionPersistence;
    await setPersistence(auth, persistence);

    const result = await signInWithPopup(auth, googleProvider);
    setStatus(`Signed in as ${result.user.email}. Redirecting...`, "success");
    window.location.href = REDIRECT_URL;
  } catch (error) {
    setStatus(mapFirebaseError(error), "error");
  } finally {
    setLoadingState(false);
  }
}

passwordInput.addEventListener("input", () => {
  evaluatePasswordRules(passwordInput.value);
});

togglePasswordBtn.addEventListener("click", () => {
  const isHidden = passwordInput.type === "password";
  passwordInput.type = isHidden ? "text" : "password";
  togglePasswordBtn.textContent = isHidden ? "Hide" : "Show";
  togglePasswordBtn.setAttribute(
    "aria-label",
    isHidden ? "Hide password" : "Show password"
  );
});

switchModeBtn.addEventListener("click", toggleMode);
googleSignInBtn.addEventListener("click", handleGoogleSignIn);

forgotLink.addEventListener("click", async (event) => {
  event.preventDefault();
  clearMessages();

  const email = emailInput.value.trim();
  if (!email) {
    emailError.textContent = "Enter your email first to receive a reset link.";
    return;
  }

  try {
    await sendPasswordResetEmail(auth, email);
    setStatus("Password reset email sent. Check your inbox.", "success");
  } catch (error) {
    setStatus(mapFirebaseError(error), "error");
  }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearMessages();

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  if (!validateInputs(email, password)) {
    return;
  }

  setLoadingState(true);

  try {
    const persistence = rememberMeInput.checked
      ? browserLocalPersistence
      : browserSessionPersistence;
    await setPersistence(auth, persistence);

    if (authMode === "login") {
      await signInWithEmailAndPassword(auth, email, password);
      setStatus("Login successful. Redirecting...", "success");
    } else {
      await createUserWithEmailAndPassword(auth, email, password);
      setStatus("Account created. Redirecting...", "success");
    }

    window.location.href = REDIRECT_URL;
  } catch (error) {
    setStatus(mapFirebaseError(error), "error");
  } finally {
    setLoadingState(false);
  }
});
