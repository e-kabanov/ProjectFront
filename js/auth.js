// Конфигурация API
const AUTH_API_URL = 'https://localhost:7130/api/auth';

// Глобальные переменные для управления аутентификацией
let currentUser = null;
let authToken = localStorage.getItem('authToken');

// Инициализация аутентификации при загрузке страницы
function initAuth() {
    // Проверяем наличие токена и валидность
    if (authToken) {
        validateToken();
    }
    updateAuthUI();
}

// Регистрация пользователя
async function register(username, password) {
    try {
        const response = await fetch(`${AUTH_API_URL}/register`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ username, password })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data || 'Ошибка регистрации');
        }

        showNotification('Регистрация успешна! Теперь вы можете войти.', 'success');
        closeAuthModal();
        return true;
    } catch (error) {
        showNotification(error.message, 'error');
        return false;
    }
}

// Вход пользователя
async function login(username, password) {
    try {
        console.log('🔐 Попытка входа для пользователя:', username);
        
        const response = await fetch(`${AUTH_API_URL}/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ username, password })
        });

        console.log('📡 Ответ сервера при входе:', response.status, response.statusText);

        if (!response.ok) {
            const errorText = await response.text();
            console.error('❌ Ошибка входа:', errorText);
            throw new Error(errorText || 'Неверное имя пользователя или пароль');
        }

        // Получаем токен как текст
        const token = await response.text();
        
        if (!token) {
            throw new Error('Пустой ответ от сервера');
        }

        console.log('✅ Токен получен:', token.substring(0, 20) + '...');
        
        // Сохраняем токен
        authToken = token;
        localStorage.setItem('authToken', authToken);

        // Получаем информацию о пользователе из токена
        currentUser = decodeJWT(authToken);
        
        if (!currentUser) {
            throw new Error('Не удалось декодировать токен');
        }
        
        console.log('👤 Информация о пользователе:', currentUser);
        
        showNotification(`Добро пожаловать, ${currentUser.name}!`, 'success');
        updateAuthUI();
        closeAuthModal();
        
        // ✅ ВАЖНО: Перенаправление на админ-панель после успешного входа
        console.log('🔄 Перенаправление на админ-панель через 1 секунду...');
        
        // Проверяем роль пользователя
        if (currentUser.role === 'Admin') {
            setTimeout(() => {
                console.log('📍 Переход на adminPanel.html');
                window.location.href = 'adminPanel.html';
            }, 1000);
        } else {
            // Если не админ, остаемся на главной
            showNotification('У вас нет прав доступа к админ-панели', 'warning');
        }
        
        return true;
    } catch (error) {
        console.error('❌ Ошибка входа:', error);
        showNotification(error.message, 'error');
        return false;
    }
}

// Выход пользователя
function logout() {
    authToken = null;
    currentUser = null;
    localStorage.removeItem('authToken');
    updateAuthUI();
    showNotification('Вы вышли из системы', 'info');
}

// Декодирование JWT токена
function decodeJWT(token) {
    try {
        if (!token || typeof token !== 'string') {
            console.error('❌ Неверный формат токена');
            return null;
        }

        const parts = token.split('.');
        if (parts.length !== 3) {
            console.error('❌ Неверный формат JWT токена');
            return null;
        }

        const payload = parts[1];
        let base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
        
        // Добавляем padding если необходимо
        switch (base64.length % 4) {
            case 0: break;
            case 2: base64 += '=='; break;
            case 3: base64 += '='; break;
            default: 
                console.error('❌ Неверная base64 строка в JWT');
                return null;
        }

        const decoded = JSON.parse(atob(base64));
        console.log('🔓 Декодированный JWT payload:', decoded);
        
        // Ищем имя пользователя в разных возможных полях
        const userName = decoded.unique_name || 
                        decoded.name || 
                        decoded.username || 
                        decoded.preferred_username ||
                        decoded.email ||
                        'Администратор'; // ← значение по умолчанию
        
        // Ищем роль в разных возможных полях
        const role = decoded.role || 
                    decoded['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'] ||
                    'user';
        
        return {
            id: decoded.nameid || decoded.sub,
            name: userName,
            role: role
        };
    } catch (error) {
        console.error('❌ Ошибка декодирования токена:', error);
        return null;
    }
}

// Валидация токена
async function validateToken() {
    if (!authToken) return false;

    try {
        const decoded = decodeJWT(authToken);
        if (!decoded) {
            logout();
            return false;
        }

        // Проверяем expiration time
        const exp = decoded.exp * 1000; // конвертируем в миллисекунды
        if (Date.now() >= exp) {
            showNotification('Сессия истекла. Пожалуйста, войдите снова.', 'warning');
            logout();
            return false;
        }

        currentUser = decoded;
        return true;
    } catch (error) {
        console.error('Ошибка валидации токена:', error);
        logout();
        return false;
    }
}

// Обновление UI в зависимости от статуса аутентификации
function updateAuthUI() {
    const authButtons = document.querySelector('.auth-buttons');
    if (!authButtons) return;

    if (currentUser && authToken) {
        authButtons.innerHTML = `
            <div class="user-info">
                <span>👤 ${currentUser.name}</span>
                <button class="btn btn-logout" onclick="logout()">Выйти</button>
            </div>
        `;
    } else {
        authButtons.innerHTML = `
            <button class="btn btn-login" onclick="showAuthModal('login')">Войти</button>
            <button class="btn btn-register" onclick="showAuthModal('register')">Зарегистрироваться</button>
        `;
    }
}

// Показать модальное окно аутентификации
function showAuthModal(type = 'login') {
    // Создаем модальное окно если его нет
    let modal = document.querySelector('.auth-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.className = 'auth-modal';
        modal.innerHTML = `
            <div class="auth-modal-content">
                <div class="auth-modal-header">
                    <h2 id="auth-modal-title">Вход</h2>
                    <button class="close-modal" onclick="closeAuthModal()">×</button>
                </div>
                <div class="auth-modal-body">
                    <form id="auth-form">
                        <div class="form-group">
                            <label for="username">Имя пользователя:</label>
                            <input type="text" id="username" name="username" required>
                        </div>
                        <div class="form-group">
                            <label for="password">Пароль:</label>
                            <input type="password" id="password" name="password" required>
                        </div>
                        <div class="form-actions">
                            <button type="submit" class="btn btn-primary" id="auth-submit-btn">Войти</button>
                            <button type="button" class="btn btn-secondary" onclick="closeAuthModal()">Отмена</button>
                        </div>
                    </form>
                    <div class="auth-switch">
                        <span id="auth-switch-text">Нет аккаунта?</span>
                        <button class="btn-link" id="auth-switch-btn">Зарегистрироваться</button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        
        // Настраиваем обработчики
        setupAuthModalHandlers();
    }

    // Устанавливаем тип модального окна
    setAuthModalType(type);
    modal.style.display = 'flex';
}

// Настройка обработчиков модального окна
function setupAuthModalHandlers() {
    const form = document.getElementById('auth-form');
    const switchBtn = document.getElementById('auth-switch-btn');
    
    form.addEventListener('submit', handleAuthSubmit);
    switchBtn.addEventListener('click', handleAuthSwitch);
}

// Установка типа модального окна (вход/регистрация)
function setAuthModalType(type) {
    const title = document.getElementById('auth-modal-title');
    const submitBtn = document.getElementById('auth-submit-btn');
    const switchText = document.getElementById('auth-switch-text');
    const switchBtn = document.getElementById('auth-switch-btn');
    
    if (type === 'register') {
        title.textContent = 'Регистрация';
        submitBtn.textContent = 'Зарегистрироваться';
        switchText.textContent = 'Уже есть аккаунт?';
        switchBtn.textContent = 'Войти';
        switchBtn.setAttribute('data-type', 'login');
    } else {
        title.textContent = 'Вход';
        submitBtn.textContent = 'Войти';
        switchText.textContent = 'Нет аккаунта?';
        switchBtn.textContent = 'Зарегистрироваться';
        switchBtn.setAttribute('data-type', 'register');
    }
    
    // Сохраняем текущий тип в data-атрибуте формы
    form.setAttribute('data-type', type);
}

// Обработка переключения между входом и регистрацией
function handleAuthSwitch(e) {
    const newType = e.target.getAttribute('data-type');
    setAuthModalType(newType);
}

// Обработка отправки формы
async function handleAuthSubmit(e) {
    e.preventDefault();
    
    const form = e.target;
    const type = form.getAttribute('data-type');
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;
    
    const submitBtn = document.getElementById('auth-submit-btn');
    const originalText = submitBtn.textContent;
    
    // Показываем индикатор загрузки
    submitBtn.disabled = true;
    submitBtn.textContent = 'Загрузка...';
    
    let success = false;
    
    if (type === 'register') {
        success = await register(username, password);
    } else {
        success = await login(username, password);
    }
    
    // Восстанавливаем кнопку
    submitBtn.disabled = false;
    submitBtn.textContent = originalText;
    
    if (success) {
        closeAuthModal();
    }
}

// Закрытие модального окна
function closeAuthModal() {
    const modal = document.querySelector('.auth-modal');
    if (modal) {
        modal.style.display = 'none';
        // Очищаем форму
        document.getElementById('auth-form').reset();
    }
}

// Показать уведомление
function showNotification(message, type = 'info') {
    // Создаем контейнер для уведомлений если его нет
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
    
    // Автоматическое удаление через 5 секунд
    setTimeout(() => {
        if (notification.parentElement) {
            notification.remove();
        }
    }, 5000);
}

// Получить заголовок с токеном для авторизованных запросов
function getAuthHeaders() {
    if (authToken) {
        return {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${authToken}`
        };
    }
    return {
        'Content-Type': 'application/json'
    };
}

// Проверка авторизации
function isAuthenticated() {
    return !!(currentUser && authToken);
}

// Получить текущего пользователя
function getCurrentUser() {
    return currentUser;
}

// Получить токен
function getToken() {
    return authToken;
}

// Инициализация при загрузке страницы
document.addEventListener('DOMContentLoaded', function() {
    initAuth();
});

// Глобальные функции
window.showAuthModal = showAuthModal;
window.closeAuthModal = closeAuthModal;
window.logout = logout;