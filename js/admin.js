// Конфигурация API
const API_CONFIG = {
    BASE_URL: 'https://localhost:7130',
    BOOKS: '/api/books',
    ADMIN_BOOKS: '/api/admin/books',
    ADMIN_AUTHORS: '/api/admin/authors', 
    ADMIN_GENRES: '/api/admin/genres',
    AUTH: '/api/auth', 
    AUTHORS: '/api/authors',
    GENRES: '/api/genres'
};

// Глобальные переменные
let currentUser = null;
let authToken = null;
let allBooks = [];
let allAuthors = [];
let allGenres = [];

// ========== УТИЛИТЫ ==========

// Получить заголовки с авторизацией
function getAuthHeaders() {
    const headers = {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
    };
    
    if (authToken) {
        headers['Authorization'] = `Bearer ${authToken}`;
    }
    
    console.log('📋 Заголовки запроса:', headers);
    return headers;
}

// Декодирование JWT токена
function decodeJWT(token) {
    try {
        if (!token) {
            console.error('❌ Токен отсутствует');
            return null;
        }

        console.log('🔐 Декодирование токена:', token.substring(0, 20) + '...');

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
        console.log('🔓 Декодированный JWT payload:', decoded);
        
        return {
            id: decoded.nameid || decoded.sub,
            name: decoded.unique_name || decoded.name || decoded.username || 'Администратор',
            role: decoded.role || decoded['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'] || 'user'
        };
    } catch (error) {
        console.error('❌ Ошибка декодирования токена:', error);
        return null;
    }
}

// Экранирование HTML
function escapeHtml(unsafe) {
    if (!unsafe) return '';
    return String(unsafe)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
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

// Показать индикатор загрузки
function showLoading(section) {
    const tableBody = document.querySelector(`#${section}-tab .books-table tbody`);
    if (tableBody) {
        const colSpan = section === 'books' ? 4 : 3;
        tableBody.innerHTML = `
            <tr>
                <td colspan="${colSpan}" style="text-align: center; padding: 3rem; color: #64748b;">
                    <div style="display: flex; flex-direction: column; align-items: center; gap: 15px;">
                        <div class="loading-spinner"></div>
                        <div>Загрузка...</div>
                    </div>
                </td>
            </tr>
        `;
    }
}

// Показать ошибку
function showError(section, message) {
    const tableBody = document.querySelector(`#${section}-tab .books-table tbody`);
    if (tableBody) {
        const colSpan = section === 'books' ? 4 : 3;
        tableBody.innerHTML = `
            <tr>
                <td colspan="${colSpan}" style="text-align: center; padding: 2rem;">
                    <p style="color: #ef4444; margin-bottom: 1rem;">Ошибка: ${message}</p>
                    <button onclick="loadTabData('${section}')" class="btn btn-primary">Попробовать снова</button>
                </td>
            </tr>
        `;
    }
}

// ========== АУТЕНТИФИКАЦИЯ ==========

// Инициализация аутентификации
function initAuth() {
    authToken = localStorage.getItem('authToken');
    console.log('🔐 Токен из localStorage:', authToken ? 'присутствует' : 'отсутствует');
    
    currentUser = authToken ? decodeJWT(authToken) : null;
    
    console.log('👤 Текущий пользователь:', currentUser);
    
    updateUserInfo();
}

// Проверка прав доступа
function checkAdminAccess() {
    console.log('🔍 Проверка доступа...');
    console.log('   - Токен:', authToken ? '✓ присутствует' : '✗ отсутствует');
    console.log('   - Пользователь:', currentUser ? '✓ присутствует' : '✗ отсутствует');
    console.log('   - Роль:', currentUser?.role || 'не определена');
    
    if (!authToken) {
        console.log('❌ Нет токена - доступ запрещен');
        return false;
    }

    if (!currentUser) {
        console.log('❌ Не удалось декодировать пользователя - доступ запрещен');
        return false;
    }

    if (currentUser.role !== 'Admin') {
        console.log(`❌ Роль "${currentUser.role}" не является Admin - доступ запрещен`);
        return false;
    }
    
    console.log('✅ Проверка доступа пройдена');
    return true;
}

// Обновление информации о пользователе
function updateUserInfo() {
    const userInfoElement = document.querySelector('.user-info');
    if (userInfoElement && currentUser) {
        userInfoElement.textContent = `👑 ${currentUser.name} (${currentUser.role})`;
    }
}

// Выход из системы
function logout() {
    authToken = null;
    currentUser = null;
    localStorage.removeItem('authToken');
    showNotification('Вы вышли из системы', 'info');
    setTimeout(() => window.location.href = 'index.html', 1000);
}

// ========== УПРАВЛЕНИЕ ТАБАМИ ==========

// Переключение табов
function setupTabs() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
            
            this.classList.add('active');
            const tabId = this.getAttribute('data-tab');
            document.getElementById(`${tabId}-tab`).classList.add('active');
            
            loadTabData(tabId);
        });
    });
}

// Загрузка данных для активного таба
function loadTabData(tabId) {
    console.log(`📂 Загрузка данных для таба: ${tabId}`);
    
    // Сбрасываем поиск при переключении табов
    const searchInput = document.querySelector('.search-bar input');
    if (searchInput) {
        searchInput.value = '';
    }
    
    switch(tabId) {
        case 'books':
            loadBooksForAdmin();
            break;
        case 'authors':
            loadAuthorsForAdmin();
            break;
        case 'genres':
            loadGenresForAdmin();
            break;
    }
}

// ========== УПРАВЛЕНИЕ КНИГАМИ ==========

// Загрузка всех книг
async function loadBooksForAdmin() {
    try {
        console.log('📚 Начало загрузки книг...');
        showLoading('books');
        
        const url = `${API_CONFIG.BASE_URL}${API_CONFIG.ADMIN_BOOKS}`;
        console.log('🔗 URL запроса:', url);
        
        const response = await fetch(url, {
            method: 'GET',
            headers: getAuthHeaders()
        });

        console.log('📡 Ответ сервера:', {
            status: response.status,
            statusText: response.statusText,
            ok: response.ok
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error('❌ Ошибка HTTP:', response.status, errorText);
            
            if (response.status === 401) {
                showNotification('Сессия истекла. Пожалуйста, войдите снова.', 'warning');
                return;
            }
            
            if (response.status === 403) {
                showNotification('Доступ запрещен. Недостаточно прав.', 'error');
                return;
            }
            
            if (response.status === 404) {
                allBooks = [];
                displayBooksInTable([]);
                showNotification('Книги не найдены в базе данных', 'info');
                return;
            }
            
            throw new Error(`Ошибка ${response.status}: ${errorText}`);
        }

        const books = await response.json();
        console.log('✅ Успешно загружены книги:', books.length, 'шт.');
        allBooks = books;
        displayBooksInTable(books);
        
    } catch (error) {
        console.error('❌ Ошибка загрузки книг:', error);
        showNotification('Не удалось загрузить книги: ' + error.message, 'error');
        showError('books', error.message);
    }
}

// Отображение книг в таблице
function displayBooksInTable(books) {
    const tableBody = document.querySelector('#books-tab .books-table tbody');
    if (!tableBody) return;

    const searchInput = document.querySelector('.search-bar input');
    const hasSearch = searchInput && searchInput.value.trim().length >= 2;

    if (!books || books.length === 0) {
        if (hasSearch) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="4" style="text-align: center; padding: 2rem; color: #64748b;">
                        🔍 Книги не найдены
                        <br>
                        <small>Попробуйте изменить поисковый запрос</small>
                    </td>
                </tr>
            `;
        } else {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="4" style="text-align: center; padding: 2rem; color: #64748b;">
                        📚 Книги не найдены
                    </td>
                </tr>
            `;
        }
        return;
    }

    tableBody.innerHTML = books.map(book => `
        <tr data-book-id="${book.id}">
            <td>
                <div class="book-title-cell">
                    <span>${escapeHtml(book.title)}</span>
                </div>
            </td>
            <td>${escapeHtml(book.authorName)}</td>
            <td>${book.genres || 'Не указан'}</td>
            <td class="actions">
                <button class="btn-edit" onclick="editBook(${book.id})" title="Редактировать">✏️</button>
                <button class="btn-delete" onclick="deleteBook(${book.id})" title="Удалить">🗑️</button>
            </td>
        </tr>
    `).join('');
    
    // Показываем количество найденных книг
    if (hasSearch) {
        showNotification(`Найдено книг: ${books.length}`, 'info');
    }
}

// Редактирование книги
async function editBook(bookId) {
    try {
        showNotification('Загрузка данных книги...', 'info');
        
        const response = await fetch(`${API_CONFIG.BASE_URL}${API_CONFIG.ADMIN_BOOKS}/${bookId}`, {
            method: 'GET',
            headers: getAuthHeaders()
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(errorText);
        }

        const book = await response.json();
        openEditBookModal(book);
        
    } catch (error) {
        console.error('Ошибка при загрузке книги:', error);
        showNotification('Ошибка при загрузке данных книги', 'error');
    }
}

// Открытие модального окна редактирования книги
function openEditBookModal(book) {
    document.getElementById('editBookId').value = book.id;
    document.getElementById('editTitle').value = book.title || '';
    document.getElementById('editAuthorId').value = book.authorId || '';
    document.getElementById('editDescription').value = book.description || '';
    document.getElementById('editPageNumber').value = book.pageNumber || '';
    document.getElementById('editYearPublished').value = book.yearPublished || '';
    document.getElementById('editRating').value = book.rating || '';
    document.getElementById('editGenreIds').value = book.genreIds ? book.genreIds.join(',') : '';
    
    document.getElementById('editBookModal').style.display = 'flex';
    showNotification(`Редактирование: "${book.title}"`, 'info');
}

// Закрытие модального окна редактирования книги
function closeEditBookModal() {
    document.getElementById('editBookModal').style.display = 'none';
    document.getElementById('editBookForm').reset();
}

// Обновление книги
async function updateBook(bookId, formData) {
    try {
        const response = await fetch(`${API_CONFIG.BASE_URL}${API_CONFIG.ADMIN_BOOKS}/${bookId}`, {
            method: 'PUT',
            headers: getAuthHeaders(),
            body: JSON.stringify(formData)
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(errorText);
        }

        showNotification('Книга успешно обновлена!', 'success');
        closeEditBookModal();
        loadBooksForAdmin();
        
    } catch (error) {
        console.error('Ошибка при обновлении книги:', error);
        showNotification('Ошибка при обновлении книги', 'error');
    }
}

// Удаление книги
async function deleteBook(bookId) {
    if (!confirm('Вы уверены, что хотите удалить эту книгу?')) {
        return;
    }
    
    try {
        const response = await fetch(`${API_CONFIG.BASE_URL}${API_CONFIG.ADMIN_BOOKS}/${bookId}`, {
            method: 'DELETE',
            headers: getAuthHeaders()
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(errorText);
        }

        showNotification('Книга успешно удалена!', 'success');
        loadBooksForAdmin();
        
    } catch (error) {
        console.error('Ошибка при удалении книги:', error);
        showNotification('Ошибка при удалении книги', 'error');
    }
}

// Открытие модального окна добавления книги
function openAddBookModal() {
    document.getElementById('addBookForm').reset();
    
    if (currentUser && currentUser.id) {
        document.getElementById('addCreatedById').value = currentUser.id;
    }
    
    document.getElementById('addBookModal').style.display = 'flex';
    showNotification('Заполните форму для добавления новой книги', 'info');
}

// Закрытие модального окна добавления книги
function closeAddBookModal() {
    document.getElementById('addBookModal').style.display = 'none';
    document.getElementById('addBookForm').reset();
}

// Добавление книги
async function addBook(formData) {
    try {
        const response = await fetch(`${API_CONFIG.BASE_URL}${API_CONFIG.ADMIN_BOOKS}`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify(formData)
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(errorText);
        }

        showNotification('Книга успешно добавлена!', 'success');
        closeAddBookModal();
        loadBooksForAdmin();
        
    } catch (error) {
        console.error('Ошибка при добавлении книги:', error);
        showNotification('Ошибка при добавлении книги', 'error');
    }
}

// ========== УПРАВЛЕНИЕ АВТОРАМИ ==========

// Загрузка всех авторов
async function loadAuthorsForAdmin() {
    try {
        showLoading('authors');
        
        console.log('👤 Загрузка авторов...');
        const url = `${API_CONFIG.BASE_URL}${API_CONFIG.ADMIN_AUTHORS}`;
        console.log('🔗 URL запроса:', url);
        
        const response = await fetch(url, {
            method: 'GET',
            headers: getAuthHeaders()
        });

        console.log('📡 Ответ сервера:', response.status, response.statusText);

        if (!response.ok) {
            const errorText = await response.text();
            console.error('❌ Ошибка HTTP:', response.status, errorText);
            
            if (response.status === 404) {
                allAuthors = [];
                displayAuthorsInTable([]);
                showNotification('Авторы не найдены', 'info');
                return;
            }
            
            throw new Error(`Ошибка загрузки: ${errorText}`);
        }

        const authors = await response.json();
        console.log('✅ Загружены авторы:', authors.length, 'шт.');
        allAuthors = authors;
        displayAuthorsInTable(authors);
        
    } catch (error) {
        console.error('Ошибка загрузки авторов:', error);
        showNotification('Не удалось загрузить авторов: ' + error.message, 'error');
        showError('authors', error.message);
    }
}

// Отображение авторов в таблице
function displayAuthorsInTable(authors) {
    const tableBody = document.querySelector('#authors-tab .books-table tbody');
    if (!tableBody) return;

    const searchInput = document.querySelector('.search-bar input');
    const hasSearch = searchInput && searchInput.value.trim().length >= 2;

    if (!authors || authors.length === 0) {
        if (hasSearch) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="3" style="text-align: center; padding: 2rem; color: #64748b;">
                        🔍 Авторы не найдены
                        <br>
                        <small>Попробуйте изменить поисковый запрос</small>
                    </td>
                </tr>
            `;
        } else {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="3" style="text-align: center; padding: 2rem; color: #64748b;">
                        👤 Авторы не найдены
                    </td>
                </tr>
            `;
        }
        return;
    }

    tableBody.innerHTML = authors.map(author => `
        <tr data-author-id="${author.id}">
            <td>${author.id}</td>
            <td>${escapeHtml(author.name)}</td>
            <td class="actions">
                <button class="btn-edit" onclick="editAuthor(${author.id})" title="Редактировать">✏️</button>
                <button class="btn-delete" onclick="deleteAuthor(${author.id})" title="Удалить">🗑️</button>
            </td>
        </tr>
    `).join('');
    
    // Показываем количество найденных авторов
    if (hasSearch) {
        showNotification(`Найдено авторов: ${authors.length}`, 'info');
    }
}

// Редактирование автора
async function editAuthor(authorId) {
    try {
        showNotification('Загрузка данных автора...', 'info');
        
        const response = await fetch(`${API_CONFIG.BASE_URL}${API_CONFIG.ADMIN_AUTHORS}/${authorId}`, {
            method: 'GET',
            headers: getAuthHeaders()
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(errorText);
        }

        const author = await response.json();
        openEditAuthorModal(author);
        
    } catch (error) {
        console.error('Ошибка при загрузке автора:', error);
        showNotification('Ошибка при загрузке данных автора', 'error');
    }
}

// Открытие модального окна редактирования автора
function openEditAuthorModal(author) {
    document.getElementById('editAuthorId').value = author.id;
    document.getElementById('editAuthorName').value = author.name || '';
    
    document.getElementById('editAuthorModal').style.display = 'flex';
    showNotification(`Редактирование автора: "${author.name}"`, 'info');
}

// Закрытие модального окна редактирования автора
function closeEditAuthorModal() {
    document.getElementById('editAuthorModal').style.display = 'none';
    document.getElementById('editAuthorForm').reset();
}

// Обновление автора
async function updateAuthor(authorId, formData) {
    try {
        console.log('🔄 Обновление автора ID:', authorId, 'Данные:', formData);
        
        const response = await fetch(`${API_CONFIG.BASE_URL}${API_CONFIG.ADMIN_AUTHORS}/${authorId}`, {
            method: 'PUT',
            headers: getAuthHeaders(),
            body: JSON.stringify(formData)
        });

        console.log('📡 Ответ при обновлении автора:', response.status, response.statusText);

        if (!response.ok) {
            const errorText = await response.text();
            
            if (response.status === 400) {
                try {
                    const errorData = JSON.parse(errorText);
                    if (errorData.errors) {
                        const errorMessages = Object.values(errorData.errors).flat().join(', ');
                        throw new Error(errorMessages);
                    }
                    throw new Error(errorData.title || errorData);
                } catch {
                    throw new Error(errorText);
                }
            }
            
            if (response.status === 404) {
                throw new Error('Автор не найден');
            }
            
            throw new Error(`Ошибка обновления: ${errorText}`);
        }

        const result = await response.text();
        console.log('✅ Автор обновлен:', result);
        
        showNotification('Автор успешно обновлен!', 'success');
        closeEditAuthorModal();
        loadAuthorsForAdmin();
        
    } catch (error) {
        console.error('❌ Ошибка при обновлении автора:', error);
        showNotification('Ошибка при обновлении автора: ' + error.message, 'error');
    }
}

// Удаление автора
async function deleteAuthor(authorId) {
    if (!confirm('Вы уверены, что хотите удалить автора? Это действие нельзя отменить.')) {
        return;
    }
    
    try {
        console.log(`🗑️ Удаление автора ID: ${authorId}`);
        showNotification('Удаление автора...', 'warning');
        
        const response = await fetch(`${API_CONFIG.BASE_URL}${API_CONFIG.ADMIN_AUTHORS}?id=${authorId}`, {
            method: 'DELETE',
            headers: getAuthHeaders()
        });

        console.log('📡 Ответ при удалении автора:', response.status, response.statusText);

        if (!response.ok) {
            const errorText = await response.text();
            
            if (response.status === 404) {
                throw new Error('Автор не найден');
            }
            
            if (response.status === 400) {
                throw new Error('Невозможно удалить автора. Возможно, у него есть книги.');
            }
            
            throw new Error(`Ошибка удаления: ${errorText}`);
        }

        const result = await response.text();
        console.log('✅ Автор удален:', result);
        
        showNotification('Автор успешно удален!', 'success');
        loadAuthorsForAdmin();
        
    } catch (error) {
        console.error('❌ Ошибка при удалении автора:', error);
        showNotification('Ошибка при удалении автора: ' + error.message, 'error');
    }
}

// Добавление автора
async function addAuthor(formData) {
    try {
        console.log('➕ Добавление автора:', formData);
        
        const response = await fetch(`${API_CONFIG.BASE_URL}${API_CONFIG.ADMIN_AUTHORS}`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify(formData)
        });

        console.log('📡 Ответ при добавлении автора:', response.status, response.statusText);

        if (!response.ok) {
            const errorText = await response.text();
            
            if (response.status === 400) {
                try {
                    const errorData = JSON.parse(errorText);
                    if (errorData.errors) {
                        const errorMessages = Object.values(errorData.errors).flat().join(', ');
                        throw new Error(errorMessages);
                    }
                    throw new Error(errorData.title || errorData);
                } catch {
                    throw new Error(errorText);
                }
            }
            
            throw new Error(`Ошибка добавления: ${errorText}`);
        }

        const result = await response.text();
        console.log('✅ Автор добавлен:', result);
        
        showNotification('Автор успешно добавлен!', 'success');
        closeAddAuthorModal();
        loadAuthorsForAdmin();
        
    } catch (error) {
        console.error('❌ Ошибка при добавлении автора:', error);
        showNotification('Ошибка при добавлении автора: ' + error.message, 'error');
    }
}

// Открытие модального окна добавления автора
function openAddAuthorModal() {
    document.getElementById('addAuthorForm').reset();
    document.getElementById('addAuthorModal').style.display = 'flex';
    showNotification('Введите имя нового автора', 'info');
}

// Закрытие модального окна добавления автора
function closeAddAuthorModal() {
    document.getElementById('addAuthorModal').style.display = 'none';
    document.getElementById('addAuthorForm').reset();
}

// ========== УПРАВЛЕНИЕ ЖАНРАМИ ==========

// Загрузка всех жанров
async function loadGenresForAdmin() {
    try {
        showLoading('genres');
        
        console.log('🏷️ Загрузка жанров...');
        const url = `${API_CONFIG.BASE_URL}${API_CONFIG.ADMIN_GENRES}`;
        console.log('🔗 URL запроса:', url);
        
        const response = await fetch(url, {
            method: 'GET',
            headers: getAuthHeaders()
        });

        console.log('📡 Ответ сервера:', response.status, response.statusText);

        if (!response.ok) {
            const errorText = await response.text();
            console.error('❌ Ошибка HTTP:', response.status, errorText);
            
            if (response.status === 404) {
                allGenres = [];
                displayGenresInTable([]);
                showNotification('Жанры не найдены', 'info');
                return;
            }
            
            throw new Error(`Ошибка загрузки: ${errorText}`);
        }

        const genres = await response.json();
        console.log('✅ Загружены жанры:', genres.length, 'шт.');
        allGenres = genres;
        displayGenresInTable(genres);
        
    } catch (error) {
        console.error('Ошибка загрузки жанров:', error);
        showNotification('Не удалось загрузить жанры: ' + error.message, 'error');
        showError('genres', error.message);
    }
}

// Отображение жанров в таблице
function displayGenresInTable(genres) {
    const tableBody = document.querySelector('#genres-tab .books-table tbody');
    if (!tableBody) return;

    const searchInput = document.querySelector('.search-bar input');
    const hasSearch = searchInput && searchInput.value.trim().length >= 2;

    if (!genres || genres.length === 0) {
        if (hasSearch) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="3" style="text-align: center; padding: 2rem; color: #64748b;">
                        🔍 Жанры не найдены
                        <br>
                        <small>Попробуйте изменить поисковый запрос</small>
                    </td>
                </tr>
            `;
        } else {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="3" style="text-align: center; padding: 2rem; color: #64748b;">
                        🏷️ Жанры не найдены
                    </td>
                </tr>
            `;
        }
        return;
    }

    tableBody.innerHTML = genres.map(genre => `
        <tr data-genre-id="${genre.id}">
            <td>${genre.id}</td>
            <td>${escapeHtml(genre.name)}</td>
            <td class="actions">
                <button class="btn-edit" onclick="editGenre(${genre.id})" title="Редактировать">✏️</button>
                <button class="btn-delete" onclick="deleteGenre(${genre.id})" title="Удалить">🗑️</button>
            </td>
        </tr>
    `).join('');
    
    // Показываем количество найденных жанров
    if (hasSearch) {
        showNotification(`Найдено жанров: ${genres.length}`, 'info');
    }
}

// Редактирование жанра
async function editGenre(genreId) {
    try {
        showNotification('Загрузка данных жанра...', 'info');
        
        console.log('🔍 Получение жанра с ID:', genreId);
        const url = `${API_CONFIG.BASE_URL}${API_CONFIG.ADMIN_GENRES}/${genreId}`;
        console.log('🔗 URL запроса:', url);
        
        const response = await fetch(url, {
            method: 'GET',
            headers: getAuthHeaders()
        });

        console.log('📡 Ответ сервера:', {
            status: response.status,
            statusText: response.statusText,
            ok: response.ok
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error('❌ Ошибка HTTP:', response.status, errorText);
            
            if (response.status === 404) {
                throw new Error('Жанр не найден');
            }
            
            if (response.status === 400) {
                throw new Error('Неверный ID жанра');
            }
            
            throw new Error(`Ошибка сервера: ${errorText}`);
        }

        const genre = await response.json();
        console.log('✅ Получен жанр:', genre);
        
        openEditGenreModal(genre);
        
    } catch (error) {
        console.error('❌ Ошибка при загрузке жанра:', error);
        showNotification('Ошибка при загрузке данных жанра: ' + error.message, 'error');
    }
}

// Открытие модального окна редактирования жанра
function openEditGenreModal(genre) {
    document.getElementById('editGenreId').value = genre.id;
    document.getElementById('editGenreName').value = genre.name || '';
    
    document.getElementById('editGenreModal').style.display = 'flex';
    showNotification(`Редактирование жанра: "${genre.name}"`, 'info');
}

// Закрытие модального окна редактирования жанра
function closeEditGenreModal() {
    document.getElementById('editGenreModal').style.display = 'none';
    document.getElementById('editGenreForm').reset();
}

// Обновление жанра
async function updateGenre(genreId, formData) {
    try {
        console.log('🔄 Обновление жанра ID:', genreId, 'Данные:', formData);
        
        const response = await fetch(`${API_CONFIG.BASE_URL}${API_CONFIG.ADMIN_GENRES}/${genreId}`, {
            method: 'PUT',
            headers: getAuthHeaders(),
            body: JSON.stringify(formData)
        });

        console.log('📡 Ответ при обновлении жанра:', response.status, response.statusText);

        if (!response.ok) {
            const errorText = await response.text();
            
            if (response.status === 400) {
                try {
                    const errorData = JSON.parse(errorText);
                    if (errorData.errors) {
                        const errorMessages = Object.values(errorData.errors).flat().join(', ');
                        throw new Error(errorMessages);
                    }
                    throw new Error(errorData.title || errorData);
                } catch {
                    throw new Error(errorText);
                }
            }
            
            if (response.status === 404) {
                throw new Error('Жанр не найден');
            }
            
            throw new Error(`Ошибка обновления: ${errorText}`);
        }

        const result = await response.text();
        console.log('✅ Жанр обновлен:', result);
        
        showNotification('Жанр успешно обновлен!', 'success');
        closeEditGenreModal();
        loadGenresForAdmin();
        
    } catch (error) {
        console.error('❌ Ошибка при обновлении жанра:', error);
        showNotification('Ошибка при обновлении жанра: ' + error.message, 'error');
    }
}

// Добавление жанра
async function addGenre(formData) {
    try {
        console.log('➕ Добавление жанра:', formData);
        
        const response = await fetch(`${API_CONFIG.BASE_URL}${API_CONFIG.ADMIN_GENRES}`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify(formData)
        });

        console.log('📡 Ответ при добавлении жанра:', response.status, response.statusText);

        if (!response.ok) {
            const errorText = await response.text();
            
            if (response.status === 400) {
                try {
                    const errorData = JSON.parse(errorText);
                    if (errorData.errors) {
                        const errorMessages = Object.values(errorData.errors).flat().join(', ');
                        throw new Error(errorMessages);
                    }
                    throw new Error(errorData.title || errorData);
                } catch {
                    throw new Error(errorText);
                }
            }
            
            throw new Error(`Ошибка добавления: ${errorText}`);
        }

        const result = await response.text();
        console.log('✅ Жанр добавлен:', result);
        
        showNotification('Жанр успешно добавлен!', 'success');
        closeAddGenreModal();
        loadGenresForAdmin();
        
    } catch (error) {
        console.error('❌ Ошибка при добавлении жанра:', error);
        showNotification('Ошибка при добавлении жанра: ' + error.message, 'error');
    }
}

// Открытие модального окна добавления жанра
function openAddGenreModal() {
    document.getElementById('addGenreForm').reset();
    document.getElementById('addGenreModal').style.display = 'flex';
    showNotification('Введите название нового жанра', 'info');
}

// Закрытие модального окна добавления жанра
function closeAddGenreModal() {
    document.getElementById('addGenreModal').style.display = 'none';
    document.getElementById('addGenreForm').reset();
}

// Удаление жанра
async function deleteGenre(genreId) {
    if (!confirm('Вы уверены, что хотите удалить этот жанр? Это действие нельзя отменить.')) {
        return;
    }
    
    try {
        console.log(`🗑️ Удаление жанра ID: ${genreId}`);
        showNotification('Удаление жанра...', 'warning');
        
        const response = await fetch(`${API_CONFIG.BASE_URL}${API_CONFIG.ADMIN_GENRES}?id=${genreId}`, {
            method: 'DELETE',
            headers: getAuthHeaders()
        });

        console.log('📡 Ответ при удалении жанра:', response.status, response.statusText);

        if (!response.ok) {
            const errorText = await response.text();
            
            if (response.status === 404) {
                throw new Error('Жанр не найден');
            }
            
            if (response.status === 400) {
                throw new Error('Невозможно удалить жанр. Возможно, есть связанные книги.');
            }
            
            throw new Error(`Ошибка удаления: ${errorText}`);
        }

        const result = await response.text();
        console.log('✅ Жанр удален:', result);
        
        showNotification('Жанр успешно удален!', 'success');
        loadGenresForAdmin();
        
    } catch (error) {
        console.error('❌ Ошибка при удалении жанра:', error);
        showNotification('Ошибка при удалении жанра: ' + error.message, 'error');
    }
}

// ========== ОБРАБОТЧИКИ ФОРМ ==========

// Обработчик формы редактирования книги
async function handleEditBookFormSubmit(e) {
    e.preventDefault();
    
    const bookId = document.getElementById('editBookId').value;
    const formData = {
        title: document.getElementById('editTitle').value,
        authorId: parseInt(document.getElementById('editAuthorId').value),
        description: document.getElementById('editDescription').value,
        pageNumber: document.getElementById('editPageNumber').value ? parseInt(document.getElementById('editPageNumber').value) : 0,
        yearPublished: document.getElementById('editYearPublished').value ? parseInt(document.getElementById('editYearPublished').value) : 0,
        rating: document.getElementById('editRating').value ? parseFloat(document.getElementById('editRating').value) : 0,
        genreIds: document.getElementById('editGenreIds').value 
            ? document.getElementById('editGenreIds').value.split(',').map(id => parseInt(id.trim())).filter(id => !isNaN(id))
            : []
    };
    
    await updateBook(bookId, formData);
}

// Обработчик формы добавления книги
async function handleAddBookFormSubmit(e) {
    e.preventDefault();
    
    const formData = {
        title: document.getElementById('addTitle').value,
        authorId: parseInt(document.getElementById('addAuthorId').value),
        createdById: parseInt(document.getElementById('addCreatedById').value),
        description: document.getElementById('addDescription').value,
        pageNumber: document.getElementById('addPageNumber').value ? parseInt(document.getElementById('addPageNumber').value) : 0,
        yearPublished: document.getElementById('addYearPublished').value ? parseInt(document.getElementById('addYearPublished').value) : 0,
        rating: document.getElementById('addRating').value ? parseFloat(document.getElementById('addRating').value) : 0,
        coverImagePath: document.getElementById('addCoverImagePath').value || null,
        filePath: document.getElementById('addFilePath').value || null,
        genreIds: document.getElementById('addGenreIds').value 
            ? document.getElementById('addGenreIds').value.split(',').map(id => parseInt(id.trim())).filter(id => !isNaN(id))
            : []
    };
    
    await addBook(formData);
}

// Обработчик формы редактирования автора
async function handleEditAuthorFormSubmit(e) {
    e.preventDefault();
    
    const authorId = parseInt(document.getElementById('editAuthorId').value);
    const authorName = document.getElementById('editAuthorName').value.trim();
    
    if (!authorName) {
        showNotification('Имя автора не может быть пустым', 'error');
        return;
    }
    
    const formData = {
        name: authorName
    };
    
    await updateAuthor(authorId, formData);
}

// Обработчик формы добавления автора
async function handleAddAuthorFormSubmit(e) {
    e.preventDefault();
    
    const authorName = document.getElementById('addAuthorName').value.trim();
    
    if (!authorName) {
        showNotification('Введите имя автора', 'error');
        return;
    }
    
    const formData = {
        name: authorName
    };
    
    await addAuthor(formData);
}

// Обработчик формы редактирования жанра
async function handleEditGenreFormSubmit(e) {
    e.preventDefault();
    
    const genreId = parseInt(document.getElementById('editGenreId').value);
    const genreName = document.getElementById('editGenreName').value.trim();
    
    if (!genreName) {
        showNotification('Название жанра не может быть пустым', 'error');
        return;
    }
    
    if (genreName.length < 2) {
        showNotification('Название жанра должно содержать минимум 2 символа', 'error');
        return;
    }
    
    const formData = {
        name: genreName
    };
    
    await updateGenre(genreId, formData);
}

// Обработчик формы добавления жанра
async function handleAddGenreFormSubmit(e) {
    e.preventDefault();
    
    const genreName = document.getElementById('addGenreName').value.trim();
    
    if (!genreName) {
        showNotification('Введите название жанра', 'error');
        return;
    }
    
    if (genreName.length < 2) {
        showNotification('Название жанра должно содержать минимум 2 символа', 'error');
        return;
    }
    
    if (genreName.length > 50) {
        showNotification('Название жанра слишком длинное', 'error');
        return;
    }
    
    const formData = {
        name: genreName
    };
    
    await addGenre(formData);
}

// ========== ПОИСК ==========

// Настройка поиска
function setupAdminSearch() {
    const searchInput = document.querySelector('.search-bar input');
    if (searchInput) {
        let searchTimeout;
        
        searchInput.addEventListener('input', function(e) {
            const searchTerm = e.target.value.trim().toLowerCase();
            const activeTab = document.querySelector('.tab-btn.active')?.getAttribute('data-tab');
            
            clearTimeout(searchTimeout);
            
            searchTimeout = setTimeout(() => {
                if (searchTerm.length === 0) {
                    // Если поиск пустой, показываем все данные активного таба
                    switch(activeTab) {
                        case 'books':
                            displayBooksInTable(allBooks);
                            break;
                        case 'authors':
                            displayAuthorsInTable(allAuthors);
                            break;
                        case 'genres':
                            displayGenresInTable(allGenres);
                            break;
                    }
                } else if (searchTerm.length >= 2) {
                    // Поиск в зависимости от активного таба
                    switch(activeTab) {
                        case 'books':
                            const filteredBooks = allBooks.filter(book => 
                                book.title.toLowerCase().includes(searchTerm) ||
                                book.authorName.toLowerCase().includes(searchTerm) ||
                                (book.genres && book.genres.toLowerCase().includes(searchTerm))
                            );
                            displayBooksInTable(filteredBooks);
                            break;
                            
                        case 'authors':
                            const filteredAuthors = allAuthors.filter(author => 
                                author.name.toLowerCase().includes(searchTerm) ||
                                author.id.toString().includes(searchTerm)
                            );
                            displayAuthorsInTable(filteredAuthors);
                            break;
                            
                        case 'genres':
                            const filteredGenres = allGenres.filter(genre => 
                                genre.name.toLowerCase().includes(searchTerm) ||
                                genre.id.toString().includes(searchTerm)
                            );
                            displayGenresInTable(filteredGenres);
                            break;
                    }
                }
            }, 300);
        });
        
        // Очистка поиска при переключении табов
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', function() {
                searchInput.value = '';
                // Автоматически вызываем поиск чтобы показать все данные
                searchInput.dispatchEvent(new Event('input'));
            });
        });
    }
}

// ========== ИНИЦИАЛИЗАЦИЯ ==========

// Загрузка стилей
function loadAdminStyles() {
    if (!document.querySelector('#admin-styles')) {
        const styles = document.createElement('style');
        styles.id = 'admin-styles';
        styles.textContent = `
            .loading-spinner {
                width: 20px;
                height: 20px;
                border: 2px solid #e2e8f0;
                border-top: 2px solid #2563eb;
                border-radius: 50%;
                animation: spin 1s linear infinite;
            }
            
            @keyframes spin {
                0% { transform: rotate(0deg); }
                100% { transform: rotate(360deg); }
            }
        `;
        document.head.appendChild(styles);
    }
}

// Основная инициализация
document.addEventListener('DOMContentLoaded', function() {
    console.log('🚀 Инициализация админ-панели');
    
    loadAdminStyles();
    initAuth();
    
    console.log('🔍 Результат инициализации:', {
        hasToken: !!authToken,
        user: currentUser,
        isAdmin: currentUser?.role === 'Admin'
    });
    
    setupTabs();
    
    // Настраиваем обработчики форм
    document.getElementById('editBookForm')?.addEventListener('submit', handleEditBookFormSubmit);
    document.getElementById('addBookForm')?.addEventListener('submit', handleAddBookFormSubmit);
    document.getElementById('editAuthorForm')?.addEventListener('submit', handleEditAuthorFormSubmit);
    document.getElementById('addAuthorForm')?.addEventListener('submit', handleAddAuthorFormSubmit);
    document.getElementById('editGenreForm')?.addEventListener('submit', handleEditGenreFormSubmit);
    document.getElementById('addGenreForm')?.addEventListener('submit', handleAddGenreFormSubmit);
    
    // Обработчик кнопки выхода
    document.querySelector('.btn-logout')?.addEventListener('click', logout);
    
    if (checkAdminAccess()) {
        console.log('✅ Доступ разрешен, начинаем загрузку данных...');
        
        setTimeout(() => {
            loadTabData('books');
            setupAdminSearch();
        }, 100);
        
    } else {
        console.log('❌ Доступ запрещен');
        showNotification('Доступ к админ-панели запрещен. Проверьте авторизацию.', 'error');
        
        const booksTab = document.querySelector('#books-tab .books-table tbody');
        if (booksTab) {
            booksTab.innerHTML = `
                <tr>
                    <td colspan="4" style="text-align: center; padding: 2rem;">
                        <p style="color: #ef4444; margin-bottom: 1rem;">Доступ запрещен</p>
                        <button onclick="window.location.href = 'index.html'" class="btn btn-primary">
                            Перейти на главную
                        </button>
                    </td>
                </tr>
            `;
        }
    }
});

// Глобальные функции
window.editBook = editBook;
window.deleteBook = deleteBook;
window.openAddBookModal = openAddBookModal;
window.closeAddBookModal = closeAddBookModal;
window.closeEditBookModal = closeEditBookModal;
window.openAddAuthorModal = openAddAuthorModal;
window.closeAddAuthorModal = closeAddAuthorModal;
window.closeEditAuthorModal = closeEditAuthorModal;
window.editAuthor = editAuthor;
window.deleteAuthor = deleteAuthor;
window.openAddGenreModal = openAddGenreModal;
window.closeAddGenreModal = closeAddGenreModal;
window.closeEditGenreModal = closeEditGenreModal;
window.editGenre = editGenre;
window.deleteGenre = deleteGenre;
window.logout = logout;
window.loadBooksForAdmin = loadBooksForAdmin;