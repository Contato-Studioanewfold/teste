import { db } from "./firebase-admin";
import admin from "firebase-admin";

/**
 * Moves a document to the 'lixeira' collection before deleting it from its original location.
 * 
 * @param {string} originalCollection The name of the collection the document belongs to.
 * @param {string} originalId The ID of the document.
 * @param {object} documentData The full data payload of the document being deleted.
 * @param {string} deletedBy The email or identifier of the user performing the deletion.
 */
export async function moveToLixeira(originalCollection, originalId, documentData, deletedBy) {
    try {
        const lixeiraRef = db.collection("lixeira").doc();
        await lixeiraRef.set({
            originalCollection,
            originalId,
            documentData,
            deletedBy,
            deletedAt: admin.firestore.FieldValue.serverTimestamp()
        });
        console.log(`[LIXEIRA] Salvou ${originalCollection}/${originalId} na lixeira.`);
        return lixeiraRef.id;
    } catch (e) {
        console.error(`[LIXEIRA ERROR] Failed to move ${originalCollection}/${originalId} to lixeira:`, e);
        throw e;
    }
}
