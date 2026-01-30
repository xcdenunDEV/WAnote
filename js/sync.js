// Chrome Sync Storage Handler for WAnote
// Enables cross-device synchronization via Chrome account

const SYNC_KEYS = {
    NOTES: 'wanote_notes',
    CATEGORIES: 'wanote_categories',
    LAST_SYNC: 'wanote_last_sync',
    DEVICE_ID: 'wanote_device_id'
};

// Maximum items per sync key (Chrome has 8KB per item limit)
const MAX_NOTES_PER_CHUNK = 20;
const SYNC_DEBOUNCE_MS = 2000;

let syncTimeout = null;
let deviceId = null;
let syncStatusCallback = null;

// Generate unique device ID
function getDeviceId() {
    if (deviceId) return deviceId;

    // Try to get from local storage first
    const stored = localStorage.getItem('wanote_device_id');
    if (stored) {
        deviceId = stored;
        return deviceId;
    }

    // Generate new device ID
    deviceId = 'device_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    localStorage.setItem('wanote_device_id', deviceId);
    return deviceId;
}

// Update sync status in UI
function updateSyncStatus(status, message = '') {
    if (syncStatusCallback) {
        syncStatusCallback(status, message);
    }
    console.log(`[Sync] ${status}: ${message}`);
}

// Set callback for sync status updates
function setSyncStatusCallback(callback) {
    syncStatusCallback = callback;
}

// Compress data for sync (remove unnecessary fields, limit size)
function compressNoteForSync(note) {
    return {
        id: note.id,
        name: note.name || '',
        phone: note.phone || '',
        category: note.category || '',
        paymentStatus: note.paymentStatus || 'unpaid',
        orderStatus: note.orderStatus || 'pending',
        order: (note.order || '').substring(0, 500), // Limit order text
        description: (note.description || '').substring(0, 300), // Limit description
        createdAt: note.createdAt,
        updatedAt: note.updatedAt,
        completedAt: note.completedAt,
        _deviceId: getDeviceId(),
        _syncedAt: new Date().toISOString()
    };
}

// Decompress note from sync
function decompressNoteFromSync(syncNote) {
    return {
        id: syncNote.id,
        name: syncNote.name || '',
        phone: syncNote.phone || '',
        category: syncNote.category || '',
        paymentStatus: syncNote.paymentStatus || 'unpaid',
        orderStatus: syncNote.orderStatus || 'pending',
        order: syncNote.order || '',
        description: syncNote.description || '',
        createdAt: syncNote.createdAt,
        updatedAt: syncNote.updatedAt,
        completedAt: syncNote.completedAt
    };
}

// Split notes into chunks for sync storage (8KB limit per item)
function chunkNotes(notes) {
    const chunks = [];
    for (let i = 0; i < notes.length; i += MAX_NOTES_PER_CHUNK) {
        chunks.push(notes.slice(i, i + MAX_NOTES_PER_CHUNK));
    }
    return chunks;
}

// Sync notes to Chrome Storage
async function syncNotesToCloud(notes) {
    try {
        updateSyncStatus('syncing', 'Menyinkronkan catatan...');

        const compressedNotes = notes.map(compressNoteForSync);
        const chunks = chunkNotes(compressedNotes);

        // Prepare sync data
        const syncData = {
            [SYNC_KEYS.LAST_SYNC]: new Date().toISOString(),
            [SYNC_KEYS.DEVICE_ID]: getDeviceId()
        };

        // Add note chunks
        chunks.forEach((chunk, index) => {
            syncData[`${SYNC_KEYS.NOTES}_${index}`] = JSON.stringify(chunk);
        });

        // Store chunk count
        syncData[`${SYNC_KEYS.NOTES}_count`] = chunks.length;

        // Clear old chunks that are no longer needed
        const oldCount = await getChunkCount();
        for (let i = chunks.length; i < oldCount; i++) {
            await new Promise(resolve => {
                chrome.storage.sync.remove(`${SYNC_KEYS.NOTES}_${i}`, resolve);
            });
        }

        // Save to Chrome Sync Storage
        await new Promise((resolve, reject) => {
            chrome.storage.sync.set(syncData, () => {
                if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                } else {
                    resolve();
                }
            });
        });

        updateSyncStatus('success', `${notes.length} catatan tersinkronisasi`);
        return true;
    } catch (error) {
        console.error('[Sync] Error syncing notes:', error);
        updateSyncStatus('error', error.message);
        return false;
    }
}

// Get chunk count from sync storage
async function getChunkCount() {
    return new Promise(resolve => {
        chrome.storage.sync.get(`${SYNC_KEYS.NOTES}_count`, (result) => {
            resolve(result[`${SYNC_KEYS.NOTES}_count`] || 0);
        });
    });
}

// Sync categories to Chrome Storage
async function syncCategoriesToCloud(categories) {
    try {
        const syncData = {
            [SYNC_KEYS.CATEGORIES]: JSON.stringify(categories)
        };

        await new Promise((resolve, reject) => {
            chrome.storage.sync.set(syncData, () => {
                if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                } else {
                    resolve();
                }
            });
        });

        return true;
    } catch (error) {
        console.error('[Sync] Error syncing categories:', error);
        return false;
    }
}

// Get notes from Chrome Storage
async function getNotesFromCloud() {
    try {
        updateSyncStatus('syncing', 'Mengambil data dari cloud...');

        const chunkCount = await getChunkCount();
        if (chunkCount === 0) {
            updateSyncStatus('success', 'Tidak ada data cloud');
            return [];
        }

        const keys = [];
        for (let i = 0; i < chunkCount; i++) {
            keys.push(`${SYNC_KEYS.NOTES}_${i}`);
        }

        const result = await new Promise(resolve => {
            chrome.storage.sync.get(keys, resolve);
        });

        let allNotes = [];
        for (let i = 0; i < chunkCount; i++) {
            const chunkData = result[`${SYNC_KEYS.NOTES}_${i}`];
            if (chunkData) {
                const chunk = JSON.parse(chunkData);
                allNotes = allNotes.concat(chunk.map(decompressNoteFromSync));
            }
        }

        updateSyncStatus('success', `${allNotes.length} catatan dari cloud`);
        return allNotes;
    } catch (error) {
        console.error('[Sync] Error getting notes from cloud:', error);
        updateSyncStatus('error', error.message);
        return [];
    }
}

// Get categories from Chrome Storage
async function getCategoriesFromCloud() {
    try {
        const result = await new Promise(resolve => {
            chrome.storage.sync.get(SYNC_KEYS.CATEGORIES, resolve);
        });

        if (result[SYNC_KEYS.CATEGORIES]) {
            return JSON.parse(result[SYNC_KEYS.CATEGORIES]);
        }
        return [];
    } catch (error) {
        console.error('[Sync] Error getting categories from cloud:', error);
        return [];
    }
}

// Merge local and cloud data (cloud wins for conflicts based on updatedAt)
function mergeNotes(localNotes, cloudNotes) {
    const mergedMap = new Map();

    // Add local notes first
    localNotes.forEach(note => {
        mergedMap.set(note.id, note);
    });

    // Merge cloud notes (newer wins)
    cloudNotes.forEach(cloudNote => {
        const localNote = mergedMap.get(cloudNote.id);

        if (!localNote) {
            // New note from cloud, assign new local ID
            const newNote = { ...cloudNote };
            delete newNote.id; // Will get new ID when added to IndexedDB
            newNote._cloudId = cloudNote.id; // Keep reference to cloud ID
            mergedMap.set(`cloud_${cloudNote.id}`, newNote);
        } else {
            // Compare updatedAt timestamps
            const localTime = new Date(localNote.updatedAt || localNote.createdAt).getTime();
            const cloudTime = new Date(cloudNote.updatedAt || cloudNote.createdAt).getTime();

            if (cloudTime > localTime) {
                // Cloud is newer, update local
                mergedMap.set(localNote.id, { ...cloudNote, id: localNote.id });
            }
        }
    });

    return Array.from(mergedMap.values());
}

// Merge categories
function mergeCategories(localCategories, cloudCategories) {
    const mergedMap = new Map();

    // Add local categories
    localCategories.forEach(cat => {
        mergedMap.set(cat.name.toLowerCase(), cat);
    });

    // Add cloud categories (don't override if exists)
    cloudCategories.forEach(cat => {
        const key = cat.name.toLowerCase();
        if (!mergedMap.has(key)) {
            mergedMap.set(key, cat);
        }
    });

    return Array.from(mergedMap.values());
}

// Debounced sync function
function scheduleSyncToCloud(notes, categories) {
    if (syncTimeout) {
        clearTimeout(syncTimeout);
    }

    syncTimeout = setTimeout(async () => {
        await syncNotesToCloud(notes);
        if (categories) {
            await syncCategoriesToCloud(categories);
        }
    }, SYNC_DEBOUNCE_MS);
}

// Listen for changes from other devices
function setupSyncListener(onDataChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'sync') return;

        // Check if notes or categories changed
        const hasNoteChanges = Object.keys(changes).some(key =>
            key.startsWith(SYNC_KEYS.NOTES)
        );
        const hasCategoryChanges = SYNC_KEYS.CATEGORIES in changes;

        // Check if change is from another device
        const lastSyncChange = changes[SYNC_KEYS.LAST_SYNC];
        const deviceChange = changes[SYNC_KEYS.DEVICE_ID];

        if (deviceChange && deviceChange.newValue !== getDeviceId()) {
            // Change from another device
            if (hasNoteChanges || hasCategoryChanges) {
                console.log('[Sync] Detected changes from another device');
                updateSyncStatus('syncing', 'Menerima data dari perangkat lain...');
                onDataChanged();
            }
        }
    });
}

// Get last sync time
async function getLastSyncTime() {
    return new Promise(resolve => {
        chrome.storage.sync.get(SYNC_KEYS.LAST_SYNC, (result) => {
            resolve(result[SYNC_KEYS.LAST_SYNC] || null);
        });
    });
}

// Get sync storage usage info
async function getSyncStorageInfo() {
    return new Promise(resolve => {
        chrome.storage.sync.getBytesInUse(null, (bytesInUse) => {
            const maxBytes = chrome.storage.sync.QUOTA_BYTES || 102400;
            resolve({
                used: bytesInUse,
                max: maxBytes,
                percentage: Math.round((bytesInUse / maxBytes) * 100)
            });
        });
    });
}

// Export functions
window.WAnoteSync = {
    getDeviceId,
    setSyncStatusCallback,
    syncNotesToCloud,
    syncCategoriesToCloud,
    getNotesFromCloud,
    getCategoriesFromCloud,
    mergeNotes,
    mergeCategories,
    scheduleSyncToCloud,
    setupSyncListener,
    getLastSyncTime,
    getSyncStorageInfo
};
