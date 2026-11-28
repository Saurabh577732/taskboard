# TaskBoard

A full-stack Kanban-style project management app built with the MERN stack. Teams can create projects, invite members with different roles, and manage tasks on a drag-and-drop board.

## Live demo

- App: https://YOUR-APP.vercel.app
- API health check: https://YOUR-API.onrender.com/api/health

The API runs on a free plan and sleeps when idle, so the first request can take about a minute.

## Features

- Register and log in with JWT authentication and bcrypt-hashed passwords
- Projects with roles: admin, member, and viewer
- Add members to a project by email
- Kanban board with To Do, In Progress, and Done columns
- Drag-and-drop to move tasks between columns
- Create, assign, prioritize, move, and delete tasks
- Protected routes and role-based permissions on the API
- Automated API tests with Jest and Supertest
## Features

- Register and log in with JWT authentication and bcrypt-hashed passwords
- Projects with roles: admin, member, and viewer
- Add members to a project by email
- Kanban board with To Do, In Progress, and Done columns
- Drag-and-drop with the exact card order saved in the database
- Task details: description, priority, due date (overdue tasks turn red), and assignee
- Real-time updates with Socket.io (changes appear instantly for everyone on the project)
- Protected routes and role-based permissions enforced on the API
- Automated API tests with Jest and Supertest

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React, Vite, React Router, Axios, @hello-pangea/dnd |
| Backend | Node.js, Express |
| Database | MongoDB Atlas, Mongoose |
| Auth | JSON Web Tokens, bcryptjs |
| Testing | Jest, Supertest |
| Hosting | Vercel (client), Render (server) |

## Project structure

```
taskboard/
├── client/              React app
│   └── src/
│       ├── api/         Axios setup
│       ├── components/  Shared components
│       ├── context/     Auth state
│       └── pages/       Login, Register, Dashboard, ProjectBoard
└── server/              Express API
    ├── config/          Database connection
    ├── controllers/     Request logic
    ├── middleware/      Auth guard
    ├── models/          Mongoose models
    ├── routes/          API routes
    └── tests/           Automated tests
```

## Run it locally

You need Node.js and a free MongoDB Atlas database.

1. Clone the repository and open it.

2. Set up the server:

```bash
cd server
npm install
```

Create a file named `.env` in `server` (see `.env.example`):

```
PORT=5000
MONGO_URI=your-mongodb-connection-string
JWT_SECRET=your-long-random-secret
```

Start it:

```bash
npm run dev
```

3. In a second terminal, set up the client:

```bash
cd client
npm install
npm run dev
```

4. Open http://localhost:5173

## Environment variables

| Where | Name | Purpose |
|---|---|---|
| server | `PORT` | Port the API listens on |
| server | `MONGO_URI` | MongoDB connection string |
| server | `JWT_SECRET` | Secret used to sign login tokens |
| client | `VITE_API_URL` | API address used in production (for example `https://YOUR-API.onrender.com/api`) |

## API overview

| Method | Endpoint | What it does |
|---|---|---|
| POST | `/api/auth/register` | Create an account |
| POST | `/api/auth/login` | Log in and get a token |
| GET | `/api/auth/me` | Get the logged-in user |
| GET | `/api/projects` | List my projects |
| POST | `/api/projects` | Create a project |
| GET | `/api/projects/:id` | Open one project |
| POST | `/api/projects/:id/members` | Add a member (admin only) |
| GET | `/api/projects/:projectId/tasks` | List tasks in a project |
| POST | `/api/projects/:projectId/tasks` | Create a task |
| PATCH | `/api/tasks/:id` | Update, move, or assign a task |
| DELETE | `/api/tasks/:id` | Delete a task |

All routes except register and login need an `Authorization: Bearer <token>` header.

## Run the tests

```bash
cd server
npm test
```

Tests run against a separate `taskboard_test` database, which is created and wiped automatically. Your real data is never touched.

## Future improvements

- Save the order of tasks within a column
- Edit task details and due dates in the browser
- Real-time board updates with Socket.io
- Email notifications

## Author

Built by: Saurabh Yadav
