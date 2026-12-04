import app from "./index.js";
app.listen(Number(process.env.PORT ?? 3001), () =>
  console.info("StudyLocker API on http://localhost:3001"),
);
