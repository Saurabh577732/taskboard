require("dotenv").config();
const mongoose = require("mongoose");
const request = require("supertest");
const app = require("../app");

// Use a separate database called "taskboard_test" so real data is never touched
const testUri = process.env.MONGO_URI.replace(/\/[^/?]*\?/, "/taskboard_test?");

// Safety check: are we really connected to the test database?
const isTestDb = () => mongoose.connection.name === "taskboard_test";

// A small helper to build the login header
const auth = (token) => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  await mongoose.connect(testUri);
  if (!isTestDb()) {
    throw new Error("Refusing to run: not connected to the test database");
  }
  await mongoose.connection.dropDatabase(); // start with an empty database
});

afterAll(async () => {
  if (isTestDb()) {
    await mongoose.connection.dropDatabase(); // clean up after the tests
  }
  await mongoose.disconnect();
});

// Data shared between the tests below (they run top to bottom)
const user = {
  name: "Test User",
  email: "test@example.com",
  password: "Pass1234",
};
let token;
let projectId;
let taskId;

describe("Auth", () => {
  test("registers a new user", async () => {
    const res = await request(app).post("/api/auth/register").send(user);

    expect(res.statusCode).toBe(201);
    expect(res.body.email).toBe(user.email);
    expect(res.body.token).toBeDefined();
    expect(res.body.password).toBeUndefined(); // the password is never sent back
  });

  test("rejects a duplicate email", async () => {
    const res = await request(app).post("/api/auth/register").send(user);

    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe("Email already registered");
  });

  test("rejects a too-short password", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "Short", email: "short@example.com", password: "123" });

    expect(res.statusCode).toBe(400);
  });

  test("logs in with the right password", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: user.email, password: user.password });

    expect(res.statusCode).toBe(200);
    expect(res.body.token).toBeDefined();
    token = res.body.token; // keep it for the next tests
  });

  test("rejects a wrong password", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: user.email, password: "wrong-password" });

    expect(res.statusCode).toBe(401);
  });

  test("blocks /me without a token", async () => {
    const res = await request(app).get("/api/auth/me");

    expect(res.statusCode).toBe(401);
  });

  test("returns the profile with a token", async () => {
    const res = await request(app).get("/api/auth/me").set(auth(token));

    expect(res.statusCode).toBe(200);
    expect(res.body.email).toBe(user.email);
    expect(res.body.password).toBeUndefined();
  });
});

describe("Projects", () => {
  test("creates a project", async () => {
    const res = await request(app)
      .post("/api/projects")
      .set(auth(token))
      .send({ title: "Test Project", description: "Made by a test" });

    expect(res.statusCode).toBe(201);
    expect(res.body.title).toBe("Test Project");
    expect(res.body.members[0].role).toBe("admin"); // the creator is the admin
    projectId = res.body._id;
  });

  test("lists my projects", async () => {
    const res = await request(app).get("/api/projects").set(auth(token));

    expect(res.statusCode).toBe(200);
    expect(res.body.length).toBe(1);
  });

  test("opens one project", async () => {
    const res = await request(app)
      .get(`/api/projects/${projectId}`)
      .set(auth(token));

    expect(res.statusCode).toBe(200);
    expect(res.body.title).toBe("Test Project");
  });

  test("rejects a project without a title", async () => {
    const res = await request(app)
      .post("/api/projects")
      .set(auth(token))
      .send({ description: "No title here" });

    expect(res.statusCode).toBe(400);
  });
});

describe("Tasks", () => {
  test("creates a task that starts in To Do", async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/tasks`)
      .set(auth(token))
      .send({ title: "First task", priority: "high" });

    expect(res.statusCode).toBe(201);
    expect(res.body.status).toBe("todo");
    taskId = res.body._id;
  });

  test("lists the tasks of the project", async () => {
    const res = await request(app)
      .get(`/api/projects/${projectId}/tasks`)
      .set(auth(token));

    expect(res.statusCode).toBe(200);
    expect(res.body.length).toBe(1);
  });

  test("moves a task to In Progress", async () => {
    const res = await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set(auth(token))
      .send({ status: "in-progress" });

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe("in-progress");
  });

  test("rejects an invalid status", async () => {
    const res = await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set(auth(token))
      .send({ status: "finished" });

    expect(res.statusCode).toBe(400);
  });

  test("deletes a task", async () => {
    const res = await request(app)
      .delete(`/api/tasks/${taskId}`)
      .set(auth(token));

    expect(res.statusCode).toBe(200);
    expect(res.body.message).toBe("Task deleted");
  });
});

describe("Permissions", () => {
  const other = {
    name: "Other User",
    email: "other@example.com",
    password: "Pass1234",
  };
  let otherToken;

  test("registers a second user", async () => {
    const res = await request(app).post("/api/auth/register").send(other);

    expect(res.statusCode).toBe(201);
    otherToken = res.body.token;
  });

  test("a stranger cannot open someone else's project", async () => {
    const res = await request(app)
      .get(`/api/projects/${projectId}`)
      .set(auth(otherToken));

    expect(res.statusCode).toBe(403);
  });

  test("a non-member cannot add members", async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/members`)
      .set(auth(otherToken))
      .send({ email: other.email });

    expect(res.statusCode).toBe(403);
  });

  test("the admin adds the second user as a viewer", async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/members`)
      .set(auth(token))
      .send({ email: other.email, role: "viewer" });

    expect(res.statusCode).toBe(201);
  });

  test("a viewer can read tasks", async () => {
    const res = await request(app)
      .get(`/api/projects/${projectId}/tasks`)
      .set(auth(otherToken));

    expect(res.statusCode).toBe(200);
  });

  test("a viewer cannot create tasks", async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/tasks`)
      .set(auth(otherToken))
      .send({ title: "Sneaky task" });

    expect(res.statusCode).toBe(403);
  });
});
describe("Reordering", () => {
  let firstId;
  let secondId;

  test("saves a new order inside a column", async () => {
    const a = await request(app)
      .post(`/api/projects/${projectId}/tasks`)
      .set(auth(token))
      .send({ title: "A" });
    const b = await request(app)
      .post(`/api/projects/${projectId}/tasks`)
      .set(auth(token))
      .send({ title: "B" });
    firstId = a.body._id;
    secondId = b.body._id;

    // Put B above A
    const res = await request(app)
      .put(`/api/projects/${projectId}/tasks/reorder`)
      .set(auth(token))
      .send({ columns: { todo: [secondId, firstId] } });

    expect(res.statusCode).toBe(200);

    const list = await request(app)
      .get(`/api/projects/${projectId}/tasks`)
      .set(auth(token));

    expect(list.body.map((t) => t.title)).toEqual(["B", "A"]);
  });

  test("moves a task to another column", async () => {
    const res = await request(app)
      .put(`/api/projects/${projectId}/tasks/reorder`)
      .set(auth(token))
      .send({ columns: { todo: [secondId], done: [firstId] } });

    expect(res.statusCode).toBe(200);

    const list = await request(app)
      .get(`/api/projects/${projectId}/tasks?status=done`)
      .set(auth(token));

    expect(list.body.length).toBe(1);
    expect(list.body[0].title).toBe("A");
  });

  test("rejects an invalid column name", async () => {
    const res = await request(app)
      .put(`/api/projects/${projectId}/tasks/reorder`)
      .set(auth(token))
      .send({ columns: { finished: [firstId] } });

    expect(res.statusCode).toBe(400);
  });

  test("blocks reordering without a token", async () => {
    const res = await request(app)
      .put(`/api/projects/${projectId}/tasks/reorder`)
      .send({ columns: { todo: [] } });

    expect(res.statusCode).toBe(401);
  });
});