// common.js - общие функции для всех страниц

// Универсальная функция показа уведомлений
function showNotification(message, type = 'info') {
    let container = document.querySelector('.notifications-container');
    if (!container) {
        container = document.createElement('div');
        container.className = 'notifications-container';
        document.body.appendChild(container);
    }
    
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `
        <span>${message}</span>
        <button onclick="this.parentElement.remove()">×</button>
    `;
    
    container.appendChild(notification);
    
    setTimeout(() => {
        if (notification.parentElement) {
            notification.remove();
        }
    }, 5000);
}

// Декодирование JWT токена
function decodeJWT(token) {
    try {
        if (!token) {
            console.error('❌ Токен отсутствует');
            return null;
        }

        const parts = token.split('.');
        if (parts.length !== 3) {
            console.error('❌ Неверный формат JWT токена');
            return null;
        }

        const payload = parts[1];
        let base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
        
        switch (base64.length % 4) {
            case 2: base64 += '=='; break;
            case 3: base64 += '='; break;
        }

        const decoded = JSON.parse(atob(base64));
        
        return {
            id: decoded.nameid || decoded.sub,
            name: decoded.unique_name || decoded.name || decoded.username || 'Пользователь',
            role: decoded.role || decoded['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'] || 'user'
        };
    } catch (error) {
        console.error('❌ Ошибка декодирования токена:', error);
        return null;
    }
}

// Проверка является ли пользователь администратором
function isUserAdmin() {
    const authToken = localStorage.getItem('authToken');
    
    if (!authToken) {
        return false;
    }

    const currentUser = decodeJWT(authToken);
    return currentUser && currentUser.role === 'Admin';
}

// Перенаправление на админ-панель с проверкой прав
function redirectToAdminPanel() {
    if (isUserAdmin()) {
        window.location.href = 'admin.html';
    } else {
        showNotification('Недостаточно прав для доступа к админ-панели', 'error');
    }
}

// Выход из системы
function logout() {
    localStorage.removeItem('authToken');
    showNotification('Вы вышли из системы', 'info');
    setTimeout(() => window.location.href = 'index.html', 1000);
}

// Инициализация аутентификации для главной страницы
function initAuthForMainPage() {
    const authToken = localStorage.getItem('authToken');
    const userInfoElement = document.querySelector('.user-info');
    const loginBtn = document.querySelector('.btn-login');
    const logoutBtn = document.querySelector('.btn-logout');
    const adminBtn = document.querySelector('.btn-admin');

    if (authToken) {
        const currentUser = decodeJWT(authToken);
        
        if (userInfoElement && currentUser) {
            userInfoElement.textContent = `👤 ${currentUser.name}`;
        }
        
        if (loginBtn) loginBtn.style.display = 'none';
        if (logoutBtn) logoutBtn.style.display = 'block';
        if (adminBtn) adminBtn.style.display = isUserAdmin() ? 'block' : 'none';
    } else {
        if (userInfoElement) userInfoElement.textContent = '👤 Гость';
        if (loginBtn) loginBtn.style.display = 'block';
        if (logoutBtn) logoutBtn.style.display = 'none';
        if (adminBtn) adminBtn.style.display = 'none';
    }
}