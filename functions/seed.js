const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

initializeApp({ projectId: 'inscription-aux-cours-9a8bf' });
const db = getFirestore();

const courses = [
  { id: 'cloud101', title: 'Introduction au Cloud', capacity: 2 },
  { id: 'devops201', title: 'DevOps et CI/CD', capacity: 30 },
  { id: 'iot301', title: 'Systèmes IoT', capacity: 25 },
];

(async () => {
  for (const c of courses) {
    await db.collection('courses').doc(c.id).set({
      title: c.title,
      capacity: c.capacity,
      enrolledCount: 0,
    });
    console.log('Cours créé :', c.id);
  }
})();