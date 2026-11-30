const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const logger = require("firebase-functions/logger");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");

initializeApp();
const db = getFirestore();

exports.onRegistrationCreated = onDocumentCreated(
  "registrations/{regId}",
  async (event) => {
    const regRef = event.data.ref;
    const { uid, courseId } = event.data.data();
    const courseRef = db.collection("courses").doc(courseId);

    // Règle métier : transaction pour éviter de dépasser la capacité
    const result = await db.runTransaction(async (tx) => {
      const [reg, course] = await Promise.all([tx.get(regRef), tx.get(courseRef)]);

      // Idempotence : un événement peut être livré plusieurs fois
      if (reg.data().status !== "pending") return null;

      if (!course.exists) {
        tx.update(regRef, { status: "rejected", reason: "course-not-found" });
        return { status: "rejected", title: courseId };
      }

      const { title, capacity, enrolledCount } = course.data();
      if (enrolledCount >= capacity) {
        tx.update(regRef, { status: "rejected", reason: "course-full" });
        return { status: "rejected", title };
      }

      tx.update(courseRef, { enrolledCount: FieldValue.increment(1) });
      tx.update(regRef, { status: "confirmed" });
      return { status: "confirmed", title };
    });

    if (!result) return;
    logger.info(`Inscription ${regRef.id} : ${result.status}`);

    // E-mail de confirmation (ou trace dans les logs)
    const user = await getAuth().getUser(uid);
    const subject = result.status === "confirmed"
      ? `Inscription confirmée : ${result.title}`
      : `Inscription refusée : ${result.title} (cours complet)`;
    await sendEmail(user.email, subject);
  }
);

async function sendEmail(to, subject) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    logger.info(`[EMAIL SIMULÉ] À : ${to} | Objet : ${subject}`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "onboarding@resend.dev",
      to,
      subject,
      text: subject,
    }),
  });
  logger.info(`Resend a répondu ${res.status} pour ${to}`);
}