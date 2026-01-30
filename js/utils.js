// Utility functions for WAnote

// Payment status configuration
const PAYMENT_STATUS = {
    paid: {
        label: 'Lunas',
        icon: '✅',
        color: '#22c55e',
        bgColor: '#dcfce7'
    },
    unpaid: {
        label: 'Belum Bayar',
        icon: '⏳',
        color: '#eab308',
        bgColor: '#fef9c3'
    }
};

// Order status configuration
const ORDER_STATUS = {
    processing: {
        label: 'Sedang Diproses',
        icon: '🔄',
        color: '#3b82f6',
        bgColor: '#dbeafe'
    },
    completed: {
        label: 'Selesai',
        icon: '✅',
        color: '#22c55e',
        bgColor: '#dcfce7'
    },
    pending: {
        label: 'Belum Selesai',
        icon: '⏸️',
        color: '#6b7280',
        bgColor: '#f3f4f6'
    },
    cancelled: {
        label: 'Cancel',
        icon: '❌',
        color: '#ef4444',
        bgColor: '#fee2e2'
    }
};

// Format date for display
function formatDate(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now - date;

    // Less than 1 minute
    if (diff < 60000) {
        return 'Baru saja';
    }

    // Less than 1 hour
    if (diff < 3600000) {
        const minutes = Math.floor(diff / 60000);
        return `${minutes} menit lalu`;
    }

    // Less than 24 hours
    if (diff < 86400000) {
        const hours = Math.floor(diff / 3600000);
        return `${hours} jam lalu`;
    }

    // Less than 3 days
    if (diff < 259200000) {
        const days = Math.floor(diff / 86400000);
        return `${days} hari lalu`;
    }

    // Format as date
    return date.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

// Get remaining time before deletion
function getRemainingTime(dateString) {
    const createdAt = new Date(dateString);
    const expiresAt = new Date(createdAt.getTime() + (3 * 24 * 60 * 60 * 1000));
    const now = new Date();
    const remaining = expiresAt - now;

    if (remaining <= 0) {
        return 'Akan dihapus';
    }

    const hours = Math.floor(remaining / 3600000);
    if (hours < 24) {
        return `${hours} jam lagi`;
    }

    const days = Math.floor(hours / 24);
    return `${days} hari lagi`;
}

// Truncate text
function truncateText(text, maxLength = 50) {
    if (!text) return '';
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength) + '...';
}

// Generate random color for new categories
function generateCategoryColor() {
    const colors = [
        '#6366f1', '#8b5cf6', '#a855f7', '#d946ef',
        '#ec4899', '#f43f5e', '#ef4444', '#f97316',
        '#f59e0b', '#eab308', '#84cc16', '#22c55e',
        '#10b981', '#14b8a6', '#06b6d4', '#0ea5e9',
        '#3b82f6', '#6366f1'
    ];
    return colors[Math.floor(Math.random() * colors.length)];
}

// Category icons available for selection
const CATEGORY_ICONS = [
    '🖨️', '📄', '🔑', '📷', '🎨', '📦', '🎁', '💼',
    '📝', '✏️', '🖼️', '👕', '🧢', '☕', '🎭', '💎',
    '🏆', '🎀', '🌟', '📌', '🔖', '📋', '💳', '🛒'
];

// Export utilities
window.WAnoteUtils = {
    PAYMENT_STATUS,
    ORDER_STATUS,
    CATEGORY_ICONS,
    formatDate,
    getRemainingTime,
    truncateText,
    generateCategoryColor
};
