// IndexedDB Handler for WAnote
// With Chrome Sync Storage integration for cross-device sync

const DB_NAME = 'WAnoteDB';
const DB_VERSION = 1;
const STORE_NOTES = 'notes';
const STORE_CATEGORIES = 'categories';

let db = null;
let syncEnabled = true;

// Initialize database
function initDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            db = request.result;
            resolve(db);
        };

        request.onupgradeneeded = (event) => {
            const database = event.target.result;

            // Create notes store
            if (!database.objectStoreNames.contains(STORE_NOTES)) {
                const notesStore = database.createObjectStore(STORE_NOTES, {
                    keyPath: 'id',
                    autoIncrement: true
                });
                notesStore.createIndex('category', 'category', { unique: false });
                notesStore.createIndex('createdAt', 'createdAt', { unique: false });
                notesStore.createIndex('paymentStatus', 'paymentStatus', { unique: false });
                notesStore.createIndex('orderStatus', 'orderStatus', { unique: false });
            }

            // Create categories store
            if (!database.objectStoreNames.contains(STORE_CATEGORIES)) {
                const categoriesStore = database.createObjectStore(STORE_CATEGORIES, {
                    keyPath: 'id',
                    autoIncrement: true
                });
                categoriesStore.createIndex('name', 'name', { unique: true });
            }
        };
    });
}

// Add default categories
async function initDefaultCategories() {
    const categories = await getAllCategories();
    if (categories.length === 0) {
        const defaults = [
            { name: 'Print Dokumen', icon: '🖨️', color: '#6366f1' },
            { name: 'Gantungan Kunci Custom', icon: '🔑', color: '#f59e0b' },
            { name: 'Foto Polaroid', icon: '📷', color: '#ec4899' }
        ];
        for (const cat of defaults) {
            await addCategory(cat);
        }
    }
}

// Notes CRUD operations
function addNote(note) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NOTES], 'readwrite');
        const store = transaction.objectStore(STORE_NOTES);

        note.createdAt = new Date().toISOString();
        note.updatedAt = new Date().toISOString();

        const request = store.add(note);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

function updateNote(note) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NOTES], 'readwrite');
        const store = transaction.objectStore(STORE_NOTES);

        note.updatedAt = new Date().toISOString();

        const request = store.put(note);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

function deleteNote(id) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NOTES], 'readwrite');
        const store = transaction.objectStore(STORE_NOTES);

        const request = store.delete(id);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}

function getNote(id) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NOTES], 'readonly');
        const store = transaction.objectStore(STORE_NOTES);

        const request = store.get(id);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

function getAllNotes() {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NOTES], 'readonly');
        const store = transaction.objectStore(STORE_NOTES);

        const request = store.getAll();
        request.onsuccess = () => {
            // Sort: non-completed notes at top (by createdAt desc), completed notes at bottom (by completedAt desc)
            const notes = request.result.sort((a, b) => {
                // If both are completed, sort by completedAt descending
                if (a.orderStatus === 'completed' && b.orderStatus === 'completed') {
                    return new Date(b.completedAt || b.updatedAt) - new Date(a.completedAt || a.updatedAt);
                }
                // Completed notes go to BOTTOM
                if (a.orderStatus === 'completed') return 1;
                if (b.orderStatus === 'completed') return -1;
                // For non-completed notes, sort by createdAt descending (newest first)
                return new Date(b.createdAt) - new Date(a.createdAt);
            });
            resolve(notes);
        };
        request.onerror = () => reject(request.error);
    });
}

// Cleanup notes older than 3 days
function cleanupOldNotes() {
    return new Promise(async (resolve, reject) => {
        try {
            const notes = await getAllNotes();
            const threeDaysAgo = new Date();
            threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);

            const oldNotes = notes.filter(note =>
                new Date(note.createdAt) < threeDaysAgo
            );

            for (const note of oldNotes) {
                await deleteNote(note.id);
            }

            resolve(oldNotes.length);
        } catch (error) {
            reject(error);
        }
    });
}

// Categories CRUD operations
function addCategory(category) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_CATEGORIES], 'readwrite');
        const store = transaction.objectStore(STORE_CATEGORIES);

        const request = store.add(category);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

function updateCategory(category) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_CATEGORIES], 'readwrite');
        const store = transaction.objectStore(STORE_CATEGORIES);

        const request = store.put(category);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

function deleteCategory(id) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_CATEGORIES], 'readwrite');
        const store = transaction.objectStore(STORE_CATEGORIES);

        const request = store.delete(id);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}

function getAllCategories() {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_CATEGORIES], 'readonly');
        const store = transaction.objectStore(STORE_CATEGORIES);

        const request = store.getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

// Trigger sync to cloud after data changes
async function triggerSync() {
    if (!syncEnabled || !window.WAnoteSync) return;

    try {
        const notes = await getAllNotes();
        const categories = await getAllCategories();
        window.WAnoteSync.scheduleSyncToCloud(notes, categories);
    } catch (error) {
        console.error('[DB] Error triggering sync:', error);
    }
}

// Initial sync from cloud (merge cloud data with local)
async function syncFromCloud() {
    if (!window.WAnoteSync) return;

    try {
        const cloudNotes = await window.WAnoteSync.getNotesFromCloud();
        const cloudCategories = await window.WAnoteSync.getCategoriesFromCloud();

        if (cloudNotes.length > 0) {
            const localNotes = await getAllNotes();
            const mergedNotes = window.WAnoteSync.mergeNotes(localNotes, cloudNotes);

            // Update local database with merged notes
            for (const note of mergedNotes) {
                if (note._cloudId && !note.id) {
                    // New note from cloud
                    delete note._cloudId;
                    await addNote(note);
                } else if (note.id) {
                    await updateNote(note);
                }
            }
        }

        if (cloudCategories.length > 0) {
            const localCategories = await getAllCategories();
            const mergedCategories = window.WAnoteSync.mergeCategories(localCategories, cloudCategories);

            for (const cat of mergedCategories) {
                if (!cat.id) {
                    await addCategory(cat);
                }
            }
        }

        return true;
    } catch (error) {
        console.error('[DB] Error syncing from cloud:', error);
        return false;
    }
}

// Enable/disable sync
function setSyncEnabled(enabled) {
    syncEnabled = enabled;
}

// Export functions
window.WAnoteDB = {
    initDB,
    initDefaultCategories,
    addNote,
    updateNote,
    deleteNote,
    getNote,
    getAllNotes,
    cleanupOldNotes,
    addCategory,
    updateCategory,
    deleteCategory,
    getAllCategories,
    triggerSync,
    syncFromCloud,
    setSyncEnabled
};
