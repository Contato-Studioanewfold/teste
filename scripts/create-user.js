const admin = require('firebase-admin');
const bcrypt = require('bcryptjs');
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env.local') });

if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n')
        })
    });
}
const db = admin.firestore();

(async () => {
    const args = process.argv.slice(2);
    if (args.length < 3) {
        console.log("Uso: node create-user.js <email> <senha> <nome> [perfil]");
        console.log('Exemplo: node create-user.js seuemail@gmail.com senha123 "Seu Nome" coord');
        process.exit(1);
    }

    const email = args[0].toLowerCase();
    const password = args[1];
    const name = args[2];
    const role = args[3] || "coord"; // "coord" para acesso total, ou "orientador"

    try {
        const userRef = db.collection('users').doc(email);
        const userDoc = await userRef.get();

        if (userDoc.exists) {
            console.log(`❌ O usuário ${email} já existe no sistema.`);

            // Opcional: Atualizar senha se desejar
            // const passwordHash = await bcrypt.hash(password, 10);
            // await userRef.update({ passwordHash, role, name });
            // console.log(`✅ Usuário ${email} atualizado com sucesso!`);

            process.exit(1);
        }

        const passwordHash = await bcrypt.hash(password, 10);

        await userRef.set({
            email,
            name,
            passwordHash,
            role,
            createdAt: admin.firestore.FieldValue.serverTimestamp()
        });

        console.log(`✅ Usuário ${email} criado com sucesso como ${role}! Você já pode fazer login com e-mail e senha.`);
        process.exit(0);
    } catch (error) {
        console.error("Erro ao criar usuário:", error);
        process.exit(1);
    }
})();
