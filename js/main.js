// Конфигурация API
const API_BASE_URL = 'https://localhost:7130/api/books';
const AUTH_API_URL = 'https://localhost:7130/api/auth';

// Глобальные переменные
let allBooks = [];
let currentSearchType = 'all';
let lastSearchTerm = '';
let currentUser = null;
let authToken = localStorage.getItem('authToken');

// ========== ОСНОВНЫЕ ФУНКЦИИ ДЛЯ КНИГ ==========

// Функция загрузки всех книг с бэкенда
async function loadBooks() {
    try {
        showLoading();
        
        const response = await fetch(API_BASE_URL, {
            method: 'GET',
            headers: getAuthHeaders(),
            mode: 'cors'
        });

        if (!response.ok) {
            if (response.status === 401) {
                showNotification('Сессия истекла. Пожалуйста, войдите снова.', 'warning');
            }
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const books = await response.json();
        
        console.log('Books data from API:', books);
        
        allBooks = books;
        currentSearchType = 'all';
        lastSearchTerm = '';
        displayBooks(books);
    } catch (error) {
        console.error('Ошибка загрузки книг:', error);
        if (error.name === 'TypeError' && error.message.includes('Failed to fetch')) {
            displayErrorMessage('Не удалось подключиться к серверу. Проверьте интернет-соединение.');
        } else {
            displayErrorMessage('Не удалось загрузить книги. Проверьте подключение к бэкенду.');
        }
    }
}

// Показать индикатор загрузки
function showLoading() {
    const booksGrid = document.querySelector('.books-grid');
    if (booksGrid) {
        booksGrid.innerHTML = '<div class="loading">Загрузка книг...</div>';
    }
}

// Функция отображения книг в сетке
function displayBooks(books, searchSource = 'all') {
    const booksGrid = document.querySelector('.books-grid');
    
    if (!booksGrid) return;
    
    if (!books || books.length === 0) {
        displayNoResults(lastSearchTerm || '');
        return;
    }

    booksGrid.innerHTML = books.map(book => {
        const imageUrl = book.coverImagePath 
            ? `https://localhost:7130${book.coverImagePath}`
            : null;
        
        return `
        <a href="bookPage.html?id=${book.id}" class="book-card" data-book-id="${book.id}">
            <div class="book-cover">
                ${imageUrl ? 
                    `<img src="${imageUrl}" alt="${book.title}" 
                         loading="lazy"
                         onerror="handleImageError(this)"
                         style="width: 100%; height: 100%; object-fit: cover; transition: transform 0.3s ease;">` : 
                    '<div class="book-cover-fallback">📖</div>'
                }
            </div>
            <div class="book-info">
                <div class="book-title">${escapeHtml(book.title)}</div>
                <div class="book-author">${escapeHtml(book.authorName)}</div>
                ${searchSource === 'both' ? '<div class="search-match">✓ Найдено по названию и автору</div>' : ''}
            </div>
        </a>
        `;
    }).join('');

    // Добавляем обработчики hover эффектов
    addBookCardHoverEffects();
    
    // Показываем информацию о результате поиска
    showSearchInfo(books.length, searchSource);
}

// Функция отображения ошибки
function displayErrorMessage(message) {
    const booksGrid = document.querySelector('.books-grid');
    if (booksGrid) {
        booksGrid.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; padding: 2rem;">
                <p style="color: #ef4444; margin-bottom: 1rem;">${message}</p>
                <button onclick="loadBooks()" class="btn btn-primary">Попробовать снова</button>
            </div>
        `;
    }
}

// Показать сообщение "ничего не найдено"
function displayNoResults(searchTerm) {
    const booksGrid = document.querySelector('.books-grid');
    if (booksGrid) {
        booksGrid.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; padding: 2rem;">
                <p style="color: #64748b; margin-bottom: 1rem;">
                    По запросу "<strong>${escapeHtml(searchTerm)}</strong>" ничего не найдено
                </p>
                <div style="display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
                    <button onclick="loadBooks()" class="btn btn-primary">Показать все книги</button>
                    <button onclick="searchSuggestions('${escapeHtml(searchTerm)}')" class="btn btn-secondary">Возможные варианты</button>
                </div>
            </div>
        `;
    }
}

// Подсказки при отсутствии результатов
function searchSuggestions(searchTerm) {
    const suggestions = [
        'Проверьте правильность написания',
        'Попробуйте сокращенный вариант',
        'Ищите только по фамилии автора',
        'Используйте часть названия книги'
    ];
    
    const booksGrid = document.querySelector('.books-grid');
    if (booksGrid) {
        booksGrid.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; padding: 2rem;">
                <p style="color: #64748b; margin-bottom: 1rem;">
                    Советы по поиску для "<strong>${escapeHtml(searchTerm)}</strong>":
                </p>
                <ul style="text-align: left; display: inline-block; margin-bottom: 1rem; color: #64748b;">
                    ${suggestions.map(s => `<li>${s}</li>`).join('')}
                </ul>
                <br>
                <button onclick="loadBooks()" class="btn btn-primary">Вернуться к всем книгам</button>
            </div>
        `;
    }
}

// ========== ФУНКЦИИ ПОИСКА ==========

// Последовательный поиск
async function sequentialSearch(searchTerm) {
    if (!searchTerm.trim()) {
        loadBooks();
        return;
    }

    try {
        showLoading();
        lastSearchTerm = searchTerm;

        // Сначала ищем по названию
        const titleResponse = await fetch(`${API_BASE_URL}/GetBookTitle?title=${encodeURIComponent(searchTerm)}`, {
            headers: getAuthHeaders()
        });
        
        if (titleResponse.ok) {
            const book = await titleResponse.json();
            currentSearchType = 'title';
            displayBooks([book], 'title');
            return;
        } else if (titleResponse.status === 404) {
            // Продолжаем поиск по автору если книга не найдена
        } else {
            throw new Error(`HTTP error! status: ${titleResponse.status}`);
        }

        // Если по названию не нашли, ищем по автору
        const authorResponse = await fetch(`${API_BASE_URL}/GetBookAuthor?name=${encodeURIComponent(searchTerm)}`, {
            headers: getAuthHeaders()
        });
        
        if (authorResponse.ok) {
            const books = await authorResponse.json();
            currentSearchType = 'author';
            displayBooks(books, 'author');
            return;
        } else if (authorResponse.status === 404) {
            displayNoResults(searchTerm);
            return;
        } else {
            throw new Error(`HTTP error! status: ${authorResponse.status}`);
        }

    } catch (error) {
        console.error('Ошибка поиска:', error);
        displayErrorMessage('Ошибка при поиске');
    }
}

// Обработка поиска
function setupSearch() {
    const searchInput = document.querySelector('.search-bar input');
    if (searchInput) {
        let searchTimeout;
        
        searchInput.addEventListener('input', function(e) {
            const searchTerm = e.target.value.trim();
            
            clearTimeout(searchTimeout);
            
            searchTimeout = setTimeout(() => {
                if (searchTerm.length === 0) {
                    loadBooks();
                } else if (searchTerm.length >= 2) {
                    sequentialSearch(searchTerm);
                }
            }, 500);
        });

        // Обработка нажатия Enter
        searchInput.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                const searchTerm = e.target.value.trim();
                if (searchTerm.length >= 2) {
                    sequentialSearch(searchTerm);
                }
            }
        });

        // Кнопка очистки поиска
        const searchBar = document.querySelector('.search-bar');
        let clearButton = searchBar.querySelector('.search-clear');
        
        if (!clearButton) {
            clearButton = document.createElement('button');
            clearButton.className = 'search-clear';
            clearButton.innerHTML = '×';
            clearButton.style.cssText = `
                position: absolute;
                right: 15px;
                top: 50%;
                transform: translateY(-50%);
                background: none;
                border: none;
                font-size: 1.2rem;
                cursor: pointer;
                color: #64748b;
                display: none;
                width: 20px;
                height: 20px;
                border-radius: 50%;
                align-items: center;
                justify-content: center;
            `;
            searchBar.style.position = 'relative';
            searchBar.appendChild(clearButton);

            clearButton.addEventListener('click', function() {
                searchInput.value = '';
                searchInput.focus();
                loadBooks();
                clearButton.style.display = 'none';
            });
        }

        // Показывать/скрывать кнопку очистки
        searchInput.addEventListener('input', function() {
            if (searchInput.value.length > 0) {
                clearButton.style.display = 'flex';
            } else {
                clearButton.style.display = 'none';
            }
        });
    }
}

// ========== ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ==========

// Обработка ошибок загрузки изображений
function handleImageError(img) {
    console.log('Image failed to load:', img.src);
    
    // Проверяем, есть ли уже fallback
    if (img.parentNode.querySelector('.book-cover-fallback')) {
        return;
    }
    
    const fallback = document.createElement('div');
    fallback.className = 'book-cover-fallback';
    fallback.innerHTML = '📖';
    
    img.style.display = 'none';
    img.parentNode.appendChild(fallback);
}

// Добавление hover эффектов для карточек книг
function addBookCardHoverEffects() {
    const bookCards = document.querySelectorAll('.book-card');
    bookCards.forEach(card => {
        const img = card.querySelector('img');
        if (img) {
            card.addEventListener('mouseenter', () => {
                img.style.transform = 'scale(1.05)';
            });
            card.addEventListener('mouseleave', () => {
                img.style.transform = 'scale(1)';
            });
        }
        
        // Добавляем плавную анимацию для всей карточки
        card.style.transition = 'all 0.3s ease';
        card.addEventListener('mouseenter', () => {
            card.style.transform = 'translateY(-5px)';
            card.style.boxShadow = '0 10px 20px rgba(0, 0, 0, 0.1)';
        });
        card.addEventListener('mouseleave', () => {
            card.style.transform = 'translateY(0)';
            card.style.boxShadow = '0 4px 6px rgba(0, 0, 0, 0.05)';
        });
    });
}

// Показать информацию о результате поиска
function showSearchInfo(count, searchSource) {
    let searchInfo = '';
    let searchDetails = '';

    switch (searchSource) {
        case 'title':
            searchInfo = `Найдена ${count} книга по названию`;
            searchDetails = `по запросу: "${lastSearchTerm}"`;
            break;
        case 'author':
            searchInfo = `Найдено ${count} ${getBookWord(count)} по автору`;
            searchDetails = `по запросу: "${lastSearchTerm}"`;
            break;
        case 'both':
            searchInfo = `Найдено ${count} ${getBookWord(count)}`;
            searchDetails = `по названию и автору: "${lastSearchTerm}"`;
            break;
        default:
            searchInfo = `Всего книг: ${count}`;
    }

    let searchInfoElement = document.querySelector('.search-info');
    if (!searchInfoElement) {
        searchInfoElement = document.createElement('div');
        searchInfoElement.className = 'search-info';
        const booksGrid = document.querySelector('.books-grid');
        if (booksGrid && booksGrid.parentNode) {
            booksGrid.parentNode.insertBefore(searchInfoElement, booksGrid);
        }
    }
    
    searchInfoElement.innerHTML = `
        <div style="text-align: center; margin: 1rem 0; padding: 1rem; background: #f8fafc; border-radius: 8px;">
            <div style="color: #1e293b; font-weight: 600;">${searchInfo}</div>
            ${searchDetails ? `<div style="color: #64748b; font-size: 0.9rem; margin-top: 5px;">${searchDetails}</div>` : ''}
            ${searchSource !== 'all' ? `
                <button onclick="loadBooks()" class="btn btn-secondary" style="margin-top: 10px; padding: 5px 15px; font-size: 0.8rem;">
                    Показать все книги
                </button>
            ` : ''}
        </div>
    `;
}

// Функция для правильного склонения слова "книга"
function getBookWord(count) {
    if (count % 10 === 1 && count % 100 !== 11) return 'книга';
    if (count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 10 || count % 100 >= 20)) return 'книги';
    return 'книг';
}

// Функция для безопасного отображения HTML
function escapeHtml(unsafe) {
    if (unsafe == null) return '';
    return String(unsafe)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

// ========== АУТЕНТИФИКАЦИЯ ==========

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

        if (!response.ok) {
            // Пытаемся получить текстовое сообщение об ошибке
            const errorText = await response.text();
            throw new Error(errorText || 'Ошибка регистрации');
        }

        // Регистрация может возвращать пользователя или просто успешный статус
        let result;
        const contentType = response.headers.get('content-type');
        if (contentType && contentType.includes('application/json')) {
            result = await response.json();
        } else {
            result = await response.text();
        }

        showNotification('Регистрация успешна! Теперь вы можете войти.', 'success');
        closeAuthModal();
        return true;
    } catch (error) {
        console.error('Ошибка регистрации:', error);
        showNotification(error.message, 'error');
        return false;
    }
}

// Вход пользователя
// Вход пользователя
// Вход пользователя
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
    if (!authToken) {
        console.log('Токен не найден');
        return false;
    }

    try {
        const decoded = decodeJWT(authToken);
        if (!decoded) {
            console.log('Не удалось декодировать токен');
            logout();
            return false;
        }

        // Проверяем expiration time
        const exp = decoded.exp * 1000;
        if (Date.now() >= exp) {
            console.log('Токен истек');
            showNotification('Сессия истекла. Пожалуйста, войдите снова.', 'warning');
            logout();
            return false;
        }

        currentUser = decoded;
        console.log('Токен валиден, пользователь:', currentUser);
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
        // Проверяем, что имя пользователя не undefined
        const displayName = currentUser.name && currentUser.name !== 'undefined' 
            ? currentUser.name 
            : 'Администратор';
        
        const displayRole = currentUser.role && currentUser.role !== 'undefined'
            ? currentUser.role
            : 'admin';

        authButtons.innerHTML = `
            <div class="user-info">
                <span>👤 ${displayName}</span>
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
        
        setupAuthModalHandlers();
    }

    setAuthModalType(type);
    modal.style.display = 'flex';
}

// Настройка обработчиков модального окна
function setupAuthModalHandlers() {
    const form = document.getElementById('auth-form');
    const switchBtn = document.getElementById('auth-switch-btn');
    
    if (form) form.addEventListener('submit', handleAuthSubmit);
    if (switchBtn) switchBtn.addEventListener('click', handleAuthSwitch);
}

// Установка типа модального окна
function setAuthModalType(type) {
    const title = document.getElementById('auth-modal-title');
    const submitBtn = document.getElementById('auth-submit-btn');
    const switchText = document.getElementById('auth-switch-text');
    const switchBtn = document.getElementById('auth-switch-btn');
    
    if (title && submitBtn && switchText && switchBtn) {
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
        
        const form = document.getElementById('auth-form');
        if (form) form.setAttribute('data-type', type);
    }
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
    const username = document.getElementById('username');
    const password = document.getElementById('password');
    
    if (!username || !password) return;
    
    const submitBtn = document.getElementById('auth-submit-btn');
    if (!submitBtn) return;
    
    const originalText = submitBtn.textContent;
    
    submitBtn.disabled = true;
    submitBtn.textContent = 'Загрузка...';
    
    let success = false;
    
    if (type === 'register') {
        success = await register(username.value, password.value);
    } else {
        success = await login(username.value, password.value);
    }
    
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
        const form = document.getElementById('auth-form');
        if (form) form.reset();
    }
}

// Показать уведомление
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

// ========== ИНИЦИАЛИЗАЦИЯ ==========

// Инициализация при загрузке страницы
document.addEventListener('DOMContentLoaded', function() {
    initAuth();
    loadBooks();
    setupSearch();
    
    // Добавляем стили только если их еще нет
    if (!document.querySelector('#book-styles')) {
        const styles = document.createElement('style');
        styles.id = 'book-styles';
        styles.textContent = `
            .book-cover-fallback {
                width: 100%;
                height: 100%;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 4rem;
                color: #64748b;
                background: linear-gradient(135deg, #e2e8f0 0%, #cbd5e1 100%);
            }
            .search-match {
                font-size: 0.8rem;
                color: #10b981;
                margin-top: 5px;
            }
            .book-card {
                transition: all 0.3s ease;
            }
            .search-clear {
                position: absolute;
                right: 15px;
                top: 50%;
                transform: translateY(-50%);
                background: none;
                border: none;
                font-size: 1.2rem;
                cursor: pointer;
                color: #64748b;
                display: none;
                width: 20px;
                height: 20px;
                border-radius: 50%;
                align-items: center;
                justify-content: center;
            }
            .search-clear:hover {
                background: #e5e7eb;
            }
        `;
        document.head.appendChild(styles);
    }
});

// Глобальные функции
window.loadBooks = loadBooks;
window.showAuthModal = showAuthModal;
window.closeAuthModal = closeAuthModal;
window.logout = logout;
window.handleImageError = handleImageError;
window.displayNoResults = displayNoResults;
window.searchSuggestions = searchSuggestions;