# Lanework

A private board for personal projects: epics, stories, tasks, bugs and releases on a drag-and-drop board, with comments,
attachments, reports, CSV/Excel import, and GitHub commits and pull requests next to the tickets they belong to.

- `frontend/`: React, TypeScript, Tailwind
- `backend/`: FastAPI, SQLAlchemy. SQLite on your machine, Postgres when deployed.

When deployed, one server hands out both the site and the API from one address.

## Run it with Docker

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/), open and running. Python and Node aren't needed.

```powershell
docker compose up --build
```

Open http://localhost:5173 and create an account. On your own machine any email works and there is no sign-up code.

This builds two images. `tracker-frontend` is nginx, which serves the site and passes `/api` on to `tracker-backend`. Only this
computer can reach the app.

| To | Run |
| --- | --- |
| Keep it running in the background | `docker compose up --build -d` |
| See what it's doing | `docker compose logs -f` |
| Stop it | `docker compose down` |
| Stop it and delete all projects and accounts | `docker compose down -v` |

Your data is kept in a Docker volume, so it survives stopping and rebuilding. Google or GitHub sign-in keys go in `backend/.env`
(copy `backend/.env.example`).

## Run it without Docker

This is handier when you are changing the code, because edits show up right away. You need Python 3.12 and Node 22.12 or newer.
Stop the Docker version first, since both use the same address.

Backend, in one terminal:

```powershell
cd backend
python -m venv .venv
.venv\Scripts\pip install -r requirements-dev.txt
copy .env.example .env
.venv\Scripts\python main.py
```

Site, in a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

Tests: `cd backend`, then `.venv\Scripts\python -m pytest`.

## Put it online for free

Render runs the app and Neon keeps the database. Neither free plan needs a card.

Render uses the `Dockerfile` in the main folder, which puts the site and the API in one image. That way they share one free service
and one address.

1. Push this folder to a repository on your own GitHub account.
2. On [neon.com](https://neon.com), create a project in AWS Singapore and copy its connection string. It starts with
   `postgresql://`.
3. On [render.com](https://render.com), choose New > Blueprint and pick the repository. Render asks for two values:
   - `DATABASE_URL`: the connection string from Neon
   - `ALLOWED_EMAILS`: your email. Separate several with commas.
4. When the deploy finishes, open the service's Environment page in Render and copy the value of `SIGNUP_CODE`.
5. Open the app's address (`https://something.onrender.com`), choose "Create an account", and enter the code.

To use another region, change `region` in `render.yaml` before step 3, and pick the matching one in Neon.

The app sleeps after 15 minutes without visitors, and the next visit takes about a minute to wake it.

## Sign in with Google or GitHub (optional)

Each button appears once its two values are set on Render's Environment page. Put your app's address in place of `<address>`.

**Google**: in [Google Cloud](https://console.cloud.google.com/auth/clients), create an OAuth client of type "Web application".

- Redirect URI: `<address>/api/v1/auth/oauth/google/callback`
- Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`
- While the consent screen is in "Testing", add your own address as a test user

**GitHub**: in [Developer settings](https://github.com/settings/developers), create an OAuth app.

- Homepage URL: `<address>`
- Callback URL: `<address>/api/v1/auth/oauth/github/callback`
- Set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`

Set up at least one. There is no "forgot password" email, so signing in with Google or GitHub and then setting a new password in
Settings is how you get back in. An existing account is matched by its verified email address.

To try them locally, make a second client that uses `http://localhost:5173` as the address, and put its values in `backend/.env`.

## Track commits and pull requests (optional)

This is free, for private repositories too.

1. In the app, open Settings > GitHub and follow the link to create a read-only token.
2. Open a project and choose "Link repository".
3. Mention a ticket's key in a commit message, such as `PS-12 fix the menu`. The commit then shows on that ticket. Open pull
   requests show on the project page.

The token expires on the date you choose on GitHub. Make a new one when it does.

## All settings

| Variable | Needed | What it does |
| --- | --- | --- |
| `DATABASE_URL` | Online | Postgres connection string |
| `JWT_SECRET_KEY` | Online | Signs sessions and encrypts saved GitHub tokens. Changing it signs everyone out and means reconnecting GitHub. |
| `ALLOWED_EMAILS` | Online | Who may have an account. Removing an email locks that account out. |
| `SIGNUP_CODE` | For email sign-up | Asked for when creating an email + password account. Leave blank to turn that off. |
| `PUBLIC_URL` | Custom domain only | The address people open. Render's own address is detected. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional | Google sign-in |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Optional | GitHub sign-in |
| `BREVO_API_KEY`, `EMAIL_SENDER` | Optional | Email notifications through [Brevo](https://www.brevo.com) |

Online, the server refuses to start if a required value is missing or unsafe, and its log says which one.

## How access works

- Every request needs a signed-in account, apart from signing in and the health check.
- A project is visible only to its members, and everyone in a project can do the same things. There are no roles.
- Passwords are hashed with Argon2. Sessions can be ended by the server, and repeated wrong passwords are slowed down.
- Everyone with an account can see the names and emails of the others, so that they can be added to a project.
