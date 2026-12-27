# RBEED AI

RBEED AI frontend and authenticated Gemini API proxy.

## Deployment status
The backend deployment files are included. The original V7 HTML frontend must be committed as `site/index.html` before GitHub Pages can publish the application.

## Deploy backend
Deploy the `backend/` directory using Render. Set these environment variables privately in the Render dashboard:
- `GEMINI_API_KEY`: Google AI Studio API key.
- `FIREBASE_SERVICE_ACCOUNT_JSON`: Firebase Admin service account JSON.
- `ALLOWED_ORIGINS`: exact frontend origin, e.g. `https://abdullah711691.github.io`.

Never commit API keys or service-account credentials.

## Frontend requirements
- Add the Firebase Web App configuration to the frontend.
- Enable Firebase Authentication providers.
- Set the app's proxy URL to the Render service URL.
- Ensure frontend requests send the Firebase ID token as `Authorization: Bearer <token>`.
- Configure Firestore Security Rules to isolate every user's data.

## Important
GitHub Pages serves static files only. It cannot run Node.js. The AI backend must be deployed separately. Do not announce production readiness until authentication, chat, streaming, image generation and voice features are tested end-to-end.