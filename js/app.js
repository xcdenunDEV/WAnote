// Main Application Logic for WAnote

// DOM Elements
const elements = {
    // Buttons
    btnAddNote: document.getElementById('btnAddNote'),
    btnAddFirst: document.getElementById('btnAddFirst'),
    btnManageCategories: document.getElementById('btnManageCategories'),
    btnCancel: document.getElementById('btnCancel'),
    btnAddCategory: document.getElementById('btnAddCategory'),

    // Filters
    filterCategory: document.getElementById('filterCategory'),
    filterPayment: document.getElementById('filterPayment'),
    filterOrder: document.getElementById('filterOrder'),

    // Stats
    statTotal: document.getElementById('statTotal'),
    statUnpaid: document.getElementById('statUnpaid'),
    statProcessing: document.getElementById('statProcessing'),

    // Lists
    notesList: document.getElementById('notesList'),
    categoryList: document.getElementById('categoryList'),
    emptyState: document.getElementById('emptyState'),

    // Note Modal
    noteModal: document.getElementById('noteModal'),
    modalTitle: document.getElementById('modalTitle'),
    modalClose: document.getElementById('modalClose'),
    noteForm: document.getElementById('noteForm'),
    noteId: document.getElementById('noteId'),
    noteTitle: document.getElementById('noteTitle'),
    notePhone: document.getElementById('notePhone'),
    btnGrabPhone: document.getElementById('btnGrabPhone'),
    noteCategory: document.getElementById('noteCategory'),
    notePayment: document.getElementById('notePayment'),
    noteOrder: document.getElementById('noteOrder'),
    noteDescription: document.getElementById('noteDescription'),

    // Category Modal
    categoryModal: document.getElementById('categoryModal'),
    categoryModalClose: document.getElementById('categoryModalClose'),
    newCategoryName: document.getElementById('newCategoryName'),
    iconPicker: document.getElementById('iconPicker'),
    iconPickerDropdown: document.getElementById('iconPickerDropdown'),

    // Toast
    toast: document.getElementById('toast')
};

// State
let currentNotes = [];
let currentCategories = [];
let selectedIcon = '🏷️';

// Initialize App
async function initApp() {
    try {
        await WAnoteDB.initDB();
        await WAnoteDB.initDefaultCategories();

        // Setup sync status callback
        if (window.WAnoteSync) {
            WAnoteSync.setSyncStatusCallback(updateSyncStatus);

            // Setup listener for changes from other devices
            WAnoteSync.setupSyncListener(async () => {
                console.log('[App] Received sync update from another device');
                await WAnoteDB.syncFromCloud();
                await loadCategories();
                await loadNotes();
                showToast('Data disinkronkan dari perangkat lain');
            });

            // Initial sync from cloud
            await WAnoteDB.syncFromCloud();
        }

        // Initial cleanup
        const cleaned = await WAnoteDB.cleanupOldNotes();
        if (cleaned > 0) {
            showToast(`${cleaned} catatan lama dihapus`);
        }

        await loadCategories();
        await loadNotes();
        setupEventListeners();

        // Trigger initial sync to cloud
        await WAnoteDB.triggerSync();

        // Listen for cleanup messages from background
        chrome.runtime.onMessage.addListener((message) => {
            if (message.action === 'cleanup') {
                WAnoteDB.cleanupOldNotes().then(loadNotes);
            }
        });
    } catch (error) {
        console.error('Failed to initialize app:', error);
        showToast('Gagal memuat aplikasi');
    }
}

// Update sync status in UI
function updateSyncStatus(status, message) {
    const indicator = document.getElementById('syncIndicator');
    if (!indicator) return;

    const icon = indicator.querySelector('.sync-icon');
    const text = indicator.querySelector('.sync-text');

    indicator.className = 'sync-indicator ' + status;

    switch (status) {
        case 'syncing':
            icon.textContent = '🔄';
            text.textContent = 'Menyinkronkan...';
            break;
        case 'success':
            icon.textContent = '☁️';
            text.textContent = 'Tersinkronisasi';
            // Reset to idle after 3 seconds
            setTimeout(() => {
                if (indicator.classList.contains('success')) {
                    indicator.className = 'sync-indicator idle';
                    icon.textContent = '☁️';
                    text.textContent = 'Sync aktif';
                }
            }, 3000);
            break;
        case 'error':
            icon.textContent = '⚠️';
            text.textContent = 'Sync gagal';
            break;
        default:
            icon.textContent = '☁️';
            text.textContent = 'Sync aktif';
    }
}

// Setup Event Listeners
function setupEventListeners() {
    // Add Note buttons
    elements.btnAddNote.addEventListener('click', () => openNoteModal());
    elements.btnAddFirst.addEventListener('click', () => openNoteModal());

    // Modal controls
    elements.modalClose.addEventListener('click', closeNoteModal);
    elements.btnCancel.addEventListener('click', closeNoteModal);
    elements.noteForm.addEventListener('submit', handleNoteSubmit);

    // Category modal
    elements.btnManageCategories.addEventListener('click', openCategoryModal);
    elements.categoryModalClose.addEventListener('click', closeCategoryModal);
    elements.btnAddCategory.addEventListener('click', handleAddCategory);

    // Phone grab button
    elements.btnGrabPhone.addEventListener('click', grabWhatsAppPhone);

    // Icon picker
    elements.iconPicker.addEventListener('click', toggleIconPicker);
    renderIconPicker();

    // Filters
    elements.filterCategory.addEventListener('change', loadNotes);
    elements.filterPayment.addEventListener('change', loadNotes);
    elements.filterOrder.addEventListener('change', loadNotes);

    // Close modals on background click
    elements.noteModal.addEventListener('click', (e) => {
        if (e.target === elements.noteModal) closeNoteModal();
    });
    elements.categoryModal.addEventListener('click', (e) => {
        if (e.target === elements.categoryModal) closeCategoryModal();
    });

    // Close icon picker when clicking outside
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.icon-picker') && !e.target.closest('.icon-picker-dropdown')) {
            elements.iconPickerDropdown.style.display = 'none';
        }
    });
}

// Load Categories
async function loadCategories() {
    currentCategories = await WAnoteDB.getAllCategories();
    renderCategoryFilter();
    renderCategorySelect();
    renderCategoryList();
}

// Render Category Filter
function renderCategoryFilter() {
    const options = currentCategories.map(cat =>
        `<option value="${cat.id}">${cat.icon} ${cat.name}</option>`
    ).join('');

    elements.filterCategory.innerHTML = `
    <option value="">Semua Kategori</option>
    ${options}
  `;
}

// Render Category Select in Form
function renderCategorySelect() {
    const options = currentCategories.map(cat =>
        `<option value="${cat.id}">${cat.icon} ${cat.name}</option>`
    ).join('');

    elements.noteCategory.innerHTML = options;
}

// Render Category List in Management Modal
function renderCategoryList() {
    if (currentCategories.length === 0) {
        elements.categoryList.innerHTML = '<p style="text-align: center; color: var(--text-muted); padding: 20px;">Belum ada kategori</p>';
        return;
    }

    elements.categoryList.innerHTML = currentCategories.map(cat => `
    <div class="category-item" data-id="${cat.id}">
      <span class="category-item-icon">${cat.icon}</span>
      <span class="category-item-name">${cat.name}</span>
      <span class="category-item-color" style="background: ${cat.color}"></span>
      <button class="btn-action delete btn-delete-category" data-id="${cat.id}" title="Hapus">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
        </svg>
      </button>
    </div>
  `).join('');

    // Add event listeners for delete buttons
    elements.categoryList.querySelectorAll('.btn-delete-category').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = parseInt(btn.dataset.id);
            deleteCategory(id);
        });
    });
}

// Load Notes
async function loadNotes() {
    currentNotes = await WAnoteDB.getAllNotes();

    // Apply filters
    let filtered = [...currentNotes];

    const categoryFilter = elements.filterCategory.value;
    const paymentFilter = elements.filterPayment.value;
    const orderFilter = elements.filterOrder.value;

    if (categoryFilter) {
        filtered = filtered.filter(note => note.category == categoryFilter);
    }
    if (paymentFilter) {
        filtered = filtered.filter(note => note.paymentStatus === paymentFilter);
    }
    if (orderFilter) {
        filtered = filtered.filter(note => note.orderStatus === orderFilter);
    }

    renderNotes(filtered);
    updateStats();
}

// Render Notes
function renderNotes(notes) {
    if (notes.length === 0) {
        elements.notesList.style.display = 'none';
        elements.emptyState.style.display = 'block';
        return;
    }

    elements.notesList.style.display = 'flex';
    elements.emptyState.style.display = 'none';

    elements.notesList.innerHTML = notes.map((note, index) => {
        const category = currentCategories.find(c => c.id == note.category);
        const paymentStatus = WAnoteUtils.PAYMENT_STATUS[note.paymentStatus];
        const orderStatus = WAnoteUtils.ORDER_STATUS[note.orderStatus];

        return `
      <div class="note-card" style="animation-delay: ${index * 0.05}s" data-id="${note.id}">
        <div class="note-header">
          <div>
            <span class="note-title">${escapeHtml(note.title)}</span>
            ${note.phone ? `<div class="note-phone">📱 ${escapeHtml(note.phone)}</div>` : ''}
          </div>
          ${category ? `
            <span class="category-badge" style="background: ${category.color}20; color: ${category.color}">
              <span class="note-category-icon">${category.icon}</span>
              ${category.name}
            </span>
          ` : ''}
        </div>
        ${note.description ? `
          <div class="note-body">
            <p class="note-description">${escapeHtml(note.description)}</p>
          </div>
        ` : ''}
        <div class="note-footer">
          <div class="note-statuses">
            <span class="status-badge ${note.paymentStatus}">
              ${paymentStatus.icon} ${paymentStatus.label}
            </span>
            <span class="status-badge ${note.orderStatus}">
              ${orderStatus.icon} ${orderStatus.label}
            </span>
          </div>
          <div class="note-meta">
            <span class="note-time">🕐 ${WAnoteUtils.formatDate(note.createdAt)}</span>
            <span class="note-expires">⏰ ${WAnoteUtils.getRemainingTime(note.createdAt)}</span>
          </div>
        </div>
        <div class="note-actions">
          <button class="btn-action btn-edit-note" data-id="${note.id}" title="Edit">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
            </svg>
          </button>
          <button class="btn-action delete btn-delete-note" data-id="${note.id}" title="Hapus">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
            </svg>
          </button>
        </div>
      </div>
    `;
    }).join('');

    // Add event listeners for cards and buttons
    elements.notesList.querySelectorAll('.note-card').forEach(card => {
        const id = parseInt(card.dataset.id);

        // Click on card opens edit
        card.addEventListener('click', (e) => {
            // Don't trigger if clicking on action buttons
            if (!e.target.closest('.note-actions')) {
                editNote(id);
            }
        });
    });

    elements.notesList.querySelectorAll('.btn-edit-note').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = parseInt(btn.dataset.id);
            editNote(id);
        });
    });

    elements.notesList.querySelectorAll('.btn-delete-note').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = parseInt(btn.dataset.id);
            confirmDeleteNote(id);
        });
    });
}

// Update Stats
function updateStats() {
    const total = currentNotes.length;
    const unpaid = currentNotes.filter(n => n.paymentStatus === 'unpaid').length;
    const processing = currentNotes.filter(n => n.orderStatus === 'processing').length;

    elements.statTotal.textContent = total;
    elements.statUnpaid.textContent = unpaid;
    elements.statProcessing.textContent = processing;
}

// Open Note Modal
function openNoteModal(note = null) {
    elements.noteModal.classList.add('active');

    if (note) {
        elements.modalTitle.textContent = 'Edit Catatan';
        elements.noteId.value = note.id;
        elements.noteTitle.value = note.title;
        elements.notePhone.value = note.phone || '';
        elements.noteCategory.value = note.category;
        elements.notePayment.value = note.paymentStatus;
        elements.noteOrder.value = note.orderStatus;
        elements.noteDescription.value = note.description || '';
    } else {
        elements.modalTitle.textContent = 'Tambah Catatan';
        elements.noteForm.reset();
        elements.noteId.value = '';
        // Try to auto-grab phone when opening new note modal
        grabWhatsAppPhone();
    }

    elements.noteTitle.focus();
}

// Close Note Modal
function closeNoteModal() {
    elements.noteModal.classList.remove('active');
    elements.noteForm.reset();
    elements.noteId.value = '';
}

// Handle Note Submit
async function handleNoteSubmit(e) {
    e.preventDefault();

    const noteData = {
        title: elements.noteTitle.value.trim(),
        phone: elements.notePhone.value.trim(),
        category: parseInt(elements.noteCategory.value),
        paymentStatus: elements.notePayment.value,
        orderStatus: elements.noteOrder.value,
        description: elements.noteDescription.value.trim()
    };

    try {
        if (elements.noteId.value) {
            // Update existing note
            noteData.id = parseInt(elements.noteId.value);
            const existingNote = await WAnoteDB.getNote(noteData.id);
            noteData.createdAt = existingNote.createdAt;

            // Set completedAt timestamp when marking as completed
            if (noteData.orderStatus === 'completed' && existingNote.orderStatus !== 'completed') {
                noteData.completedAt = new Date().toISOString();
            } else if (existingNote.completedAt) {
                noteData.completedAt = existingNote.completedAt;
            }

            await WAnoteDB.updateNote(noteData);
            showToast('Catatan berhasil diperbarui');
        } else {
            // Add new note
            await WAnoteDB.addNote(noteData);
            showToast('Catatan berhasil ditambahkan');
        }

        closeNoteModal();
        await loadNotes();
        await WAnoteDB.triggerSync();
    } catch (error) {
        console.error('Failed to save note:', error);
        showToast('Gagal menyimpan catatan');
    }
}

// Edit Note
async function editNote(id) {
    const note = await WAnoteDB.getNote(id);
    if (note) {
        openNoteModal(note);
    }
}

// Confirm Delete Note
function confirmDeleteNote(id) {
    const card = document.querySelector(`.note-card[data-id="${id}"]`);
    if (!card) return;

    // Add confirm overlay
    const overlay = document.createElement('div');
    overlay.className = 'confirm-delete';
    overlay.innerHTML = `
    <p>Hapus catatan ini?</p>
    <div class="confirm-delete-actions">
      <button class="btn-cancel">Batal</button>
      <button class="btn-danger">Hapus</button>
    </div>
  `;

    // Add event listeners
    overlay.querySelector('.btn-cancel').addEventListener('click', (e) => {
        e.stopPropagation();
        overlay.remove();
    });

    overlay.querySelector('.btn-danger').addEventListener('click', (e) => {
        e.stopPropagation();
        deleteNote(id);
    });

    card.style.position = 'relative';
    card.appendChild(overlay);
}

// Delete Note
async function deleteNote(id) {
    try {
        await WAnoteDB.deleteNote(id);
        showToast('Catatan berhasil dihapus');
        await loadNotes();
        await WAnoteDB.triggerSync();
    } catch (error) {
        console.error('Failed to delete note:', error);
        showToast('Gagal menghapus catatan');
    }
}

// Open Category Modal
function openCategoryModal() {
    elements.categoryModal.classList.add('active');
    selectedIcon = '🏷️';
    elements.iconPicker.textContent = selectedIcon;
    elements.newCategoryName.value = '';
}

// Close Category Modal
function closeCategoryModal() {
    elements.categoryModal.classList.remove('active');
}

// Toggle Icon Picker
function toggleIconPicker(e) {
    e.stopPropagation();
    const dropdown = elements.iconPickerDropdown;
    dropdown.style.display = dropdown.style.display === 'none' ? 'grid' : 'none';
}

// Render Icon Picker
function renderIconPicker() {
    elements.iconPickerDropdown.innerHTML = WAnoteUtils.CATEGORY_ICONS.map(icon => `
    <button type="button" class="icon-option" data-icon="${icon}">${icon}</button>
  `).join('');

    // Add event listeners for icon buttons
    elements.iconPickerDropdown.querySelectorAll('.icon-option').forEach(btn => {
        btn.addEventListener('click', () => {
            selectIcon(btn.dataset.icon);
        });
    });
}

// Select Icon
function selectIcon(icon) {
    selectedIcon = icon;
    elements.iconPicker.textContent = icon;
    elements.iconPickerDropdown.style.display = 'none';
}

// Handle Add Category
async function handleAddCategory() {
    const name = elements.newCategoryName.value.trim();

    if (!name) {
        showToast('Masukkan nama kategori');
        return;
    }

    try {
        await WAnoteDB.addCategory({
            name: name,
            icon: selectedIcon,
            color: WAnoteUtils.generateCategoryColor()
        });

        showToast('Kategori berhasil ditambahkan');
        elements.newCategoryName.value = '';
        selectedIcon = '🏷️';
        elements.iconPicker.textContent = selectedIcon;

        await loadCategories();
        await WAnoteDB.triggerSync();
    } catch (error) {
        console.error('Failed to add category:', error);
        if (error.name === 'ConstraintError') {
            showToast('Kategori sudah ada');
        } else {
            showToast('Gagal menambah kategori');
        }
    }
}

// Delete Category
async function deleteCategory(id) {
    try {
        await WAnoteDB.deleteCategory(id);
        showToast('Kategori berhasil dihapus');
        await loadCategories();
        await WAnoteDB.triggerSync();
    } catch (error) {
        console.error('Failed to delete category:', error);
        showToast('Gagal menghapus kategori');
    }
}

// Show Toast
function showToast(message) {
    const toast = elements.toast;
    toast.querySelector('.toast-message').textContent = message;
    toast.classList.add('show');

    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

// Escape HTML
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Grab WhatsApp phone from active chat
async function grabWhatsAppPhone() {
    try {
        // Get current active tab
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

        if (!tab || !tab.url || !tab.url.includes('web.whatsapp.com')) {
            showToast('Buka WhatsApp Web terlebih dahulu');
            return;
        }

        // Inject and execute script to get phone number
        const results = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: () => {
                // Helper function to clean phone number
                const cleanPhone = (text) => {
                    if (!text) return null;
                    const cleaned = text.replace(/[^\d+]/g, '');
                    return cleaned.length > 6 ? cleaned : null;
                };

                // Helper to check if string looks like a phone number
                const isPhoneNumber = (text) => {
                    if (!text) return false;
                    // Must have at least 7 digits and mostly digits
                    const digits = text.replace(/[^\d]/g, '');
                    return digits.length >= 7 && /^[\+\d\s\-\(\)]+$/.test(text.trim());
                };

                try {
                    // Method 1: Check URL for phone number (most reliable)
                    const url = window.location.href;
                    const urlMatch = url.match(/\/(\d{10,})(?:@|$)/);
                    if (urlMatch) {
                        return urlMatch[1];
                    }

                    // Method 2: Look in the right-side contact info panel (if open)
                    // This shows phone for saved contacts
                    const contactInfoPhone = document.querySelector('[data-testid="chat-info-drawer"] span.selectable-text');
                    if (contactInfoPhone) {
                        const text = contactInfoPhone.textContent;
                        if (isPhoneNumber(text)) {
                            return cleanPhone(text);
                        }
                    }

                    // Method 3: Look for phone in contact details section
                    const phoneSection = document.querySelectorAll('[data-testid="chat-info-drawer"] [role="button"]');
                    for (const section of phoneSection) {
                        const text = section.textContent;
                        if (isPhoneNumber(text)) {
                            return cleanPhone(text);
                        }
                    }

                    // Method 4: Check subtitle under contact name (sometimes shows phone)
                    const subtitleSpan = document.querySelector('#main header span[title] + span');
                    if (subtitleSpan) {
                        const text = subtitleSpan.textContent;
                        if (isPhoneNumber(text)) {
                            return cleanPhone(text);
                        }
                    }

                    // Method 5: Direct header title for unsaved contacts
                    const headerSpan = document.querySelector('#main header span[dir="auto"][title]');
                    if (headerSpan) {
                        const title = headerSpan.getAttribute('title');
                        if (isPhoneNumber(title)) {
                            return cleanPhone(title);
                        }
                    }

                    // Method 6: Look in any copyable-text or selectable-text
                    const selectableTexts = document.querySelectorAll('.selectable-text.copyable-text');
                    for (const el of selectableTexts) {
                        const text = el.textContent || el.innerText;
                        if (isPhoneNumber(text) && text.length < 20) {
                            return cleanPhone(text);
                        }
                    }

                    // Method 7: Check all spans in header for phone pattern
                    const allSpans = document.querySelectorAll('#main header span');
                    for (const span of allSpans) {
                        const text = span.textContent || span.innerText;
                        if (isPhoneNumber(text)) {
                            return cleanPhone(text);
                        }
                    }

                    // If we reach here, couldn't find phone - might need to open contact info
                    // Return special code to indicate saved contact
                    const contactName = document.querySelector('#main header span[dir="auto"][title]');
                    if (contactName && contactName.getAttribute('title')) {
                        return 'SAVED_CONTACT:' + contactName.getAttribute('title');
                    }

                    return null;
                } catch (e) {
                    console.error('WAnote extraction error:', e);
                    return null;
                }
            }
        });

        if (results && results[0] && results[0].result) {
            const result = results[0].result;

            if (result.startsWith('SAVED_CONTACT:')) {
                // It's a saved contact, prompt user
                const contactName = result.replace('SAVED_CONTACT:', '');
                showToast(`Kontak "${contactName}" tersave. Klik info kontak untuk lihat nomor.`);
            } else {
                elements.notePhone.value = result;
                showToast('Nomor berhasil diambil!');
            }
        } else {
            showToast('Tidak dapat mengambil nomor. Pastikan chat terbuka.');
        }
    } catch (error) {
        console.error('Failed to grab phone:', error);
        showToast('Gagal mengambil nomor dari WhatsApp');
    }
}

// Initialize on load
document.addEventListener('DOMContentLoaded', initApp);
