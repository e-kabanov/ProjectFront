// Конфигурация API
const API_BASE_URL = 'https://localhost:7130/api/books';

// Глобальная переменная для текущей книги
let currentBook = null;

// Получить ID книги из URL параметров
function getBookIdFromUrl() {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get('id');
}

// Загрузить информацию о книге
async function loadBookDetails() {
    const bookId = getBookIdFromUrl();
    
    if (!bookId) {
        displayErrorMessage('Книга не найдена');
        return;
    }

    try {
        showBookLoading();
        
        const response = await fetch(`${API_BASE_URL}/${bookId}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
            },
            mode: 'cors'
        });

        if (!response.ok) {
            if (response.status === 404) {
                displayErrorMessage('Книга не найдена');
                return;
            }
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const book = await response.json();
        currentBook = book;
        displayBookDetails(book);
    } catch (error) {
        console.error('Ошибка загрузки книги:', error);
        displayErrorMessage('Не удалось загрузить информацию о книге');
    }
}

// Показать индикатор загрузки на странице книги
function showBookLoading() {
    const descriptionText = document.querySelector('.description-text');
    if (descriptionText) {
        descriptionText.textContent = 'Загрузка описания...';
    }
    
    const bookTitle = document.querySelector('.book-title');
    if (bookTitle) {
        bookTitle.textContent = 'Загрузка...';
    }
    
    const bookAuthor = document.querySelector('.book-author');
    if (bookAuthor) {
        bookAuthor.textContent = 'Загрузка...';
    }
    
    const detailValues = document.querySelectorAll('.detail-value');
    detailValues.forEach(value => {
        value.textContent = '-';
    });
}

// Отобразить детальную информацию о книге
function displayBookDetails(book) {
    // Основная информация
    const bookTitle = document.querySelector('.book-title');
    const bookAuthor = document.querySelector('.book-author');
    const bookGenre = document.querySelector('.book-genre');
    const bookCover = document.querySelector('.book-cover-large');
    const descriptionText = document.querySelector('.description-text');
    
    if (bookTitle) bookTitle.textContent = book.title || 'Название не указано';
    if (bookAuthor) bookAuthor.textContent = book.authorName || 'Автор не указан';
    
    // Жанры книги
    if (bookGenre) {
        if (book.genres && book.genres.length > 0) {
            bookGenre.textContent = book.genres.join(' • ');
        } else {
            bookGenre.textContent = 'Жанр не указан';
            bookGenre.style.color = '#64748b';
            bookGenre.style.fontStyle = 'italic';
        }
    }
    
    // Обложка книги
    if (bookCover) {
        if (book.coverImagePath) {
            const imageUrl = `https://localhost:7130${book.coverImagePath}`;
            bookCover.innerHTML = `
                <img src="${imageUrl}" alt="${book.title}" 
                     onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';"
                     style="width: 100%; height: 100%; object-fit: cover; border-radius: 12px;">
                <div style="display: none; width: 100%; height: 100%; align-items: center; justify-content: center; font-size: 6rem; color: #64748b;">📖</div>
            `;
        } else {
            bookCover.innerHTML = '📖';
        }
    }
    
    // Описание
    if (descriptionText) {
        descriptionText.textContent = book.description || 'Описание отсутствует.';
    }
    
    // Детальная информация
    updateBookDetails(book);
    
    // Настройка кнопки чтения
    setupReadButton(book);
    
    // Обновляем заголовок страницы
    document.title = `${book.title} - Электронная библиотека`;
}

// Обновить детальную информацию (страницы, год и т.д.)
function updateBookDetails(book) {
    const detailValues = document.querySelectorAll('.detail-value');
    
    if (detailValues.length >= 4) {
        // Страницы
        detailValues[0].textContent = book.pageCount ? `${book.pageCount}` : '—';
        
        // Год издания
        detailValues[1].textContent = book.publicationYear ? `${book.publicationYear}` : '—';
        
        // Рейтинг
        if (book.rating) {
            detailValues[2].textContent = `${book.rating}/5`;
            detailValues[2].innerHTML += ` <span style="color: #fbbf24;">${getStarRating(book.rating)}</span>`;
        } else {
            detailValues[2].textContent = '—';
        }
        
        // Количество жанров
        if (book.genres && book.genres.length > 0) {
            detailValues[3].textContent = book.genres.length;
        } else {
            detailValues[3].textContent = '0';
        }
    }
}

// Функция для отображения рейтинга звездочками
function getStarRating(rating) {
    const fullStars = Math.floor(rating);
    const halfStar = rating % 1 >= 0.5;
    const emptyStars = 5 - fullStars - (halfStar ? 1 : 0);
    
    return '★'.repeat(fullStars) + (halfStar ? '½' : '') + '☆'.repeat(emptyStars);
}

// Настройка кнопки "Читать онлайн"
function setupReadButton(book) {
    const readButton = document.querySelector('.btn-read');
    if (!readButton) return;

    // Очищаем предыдущие обработчики
    const newReadButton = readButton.cloneNode(true);
    readButton.parentNode.replaceChild(newReadButton, readButton);

    if (book.filePath) {
        // Книга доступна для чтения
        newReadButton.innerHTML = '<span>📖</span> Читать онлайн';
        newReadButton.style.background = 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)';
        newReadButton.style.cursor = 'pointer';
        newReadButton.disabled = false;
        
        newReadButton.addEventListener('click', function() {
            openPdf(book.filePath, book.title);
        });
        
        // Добавляем информацию о формате
        const formatInfo = document.createElement('div');
        formatInfo.style.cssText = 'margin-top: 10px; font-size: 0.9rem; color: #64748b; text-align: center;';
        formatInfo.innerHTML = '<small>Формат: PDF • Открывается в новом окне</small>';
        
        if (!newReadButton.nextElementSibling || !newReadButton.nextElementSibling.classList.contains('format-info')) {
            newReadButton.parentNode.appendChild(formatInfo);
            formatInfo.className = 'format-info';
        }
        
    } else {
        // Книга недоступна
        newReadButton.innerHTML = '<span>🔒</span> Чтение временно недоступно';
        newReadButton.style.background = '#6b7280';
        newReadButton.style.cursor = 'not-allowed';
        newReadButton.disabled = true;
        
        // Убираем информацию о формате если была
        const formatInfo = newReadButton.nextElementSibling;
        if (formatInfo && formatInfo.classList.contains('format-info')) {
            formatInfo.remove();
        }
    }
}

// Функция открытия PDF
function openPdf(filePath, bookTitle) {
    const fullPdfUrl = `https://localhost:7130${filePath}`;
    
    // Проверяем доступность файла перед открытием
    checkFileExists(fullPdfUrl).then(exists => {
        if (exists) {
            // Открываем в новом окне
            const newWindow = window.open(fullPdfUrl, '_blank');
            
            if (!newWindow || newWindow.closed || typeof newWindow.closed == 'undefined') {
                // Если браузер заблокировал popup, предлагаем альтернативу
                showPdfFallback(fullPdfUrl, bookTitle);
            }
        } else {
            showPdfError('Файл книги не найден на сервере');
        }
    }).catch(error => {
        console.error('Ошибка проверки файла:', error);
        showPdfError('Ошибка доступа к файлу');
    });
}

// Проверка существования файла
async function checkFileExists(url) {
    try {
        const response = await fetch(url, { method: 'HEAD' });
        return response.ok;
    } catch (error) {
        return false;
    }
}

// Альтернативный способ открытия PDF если popup заблокирован
function showPdfFallback(pdfUrl, bookTitle) {
    const fallbackHtml = `
        <div style="text-align: center; padding: 2rem; background: #f0f9ff; border-radius: 8px; margin-top: 1rem;">
            <p style="color: #0369a1; margin-bottom: 1rem;">
                Браузер заблокировал открытие в новом окне. Выберите действие:
            </p>
            <div style="display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
                <button onclick="window.open('${pdfUrl}', '_blank')" class="btn btn-primary">
                    Попробовать снова
                </button>
                <button onclick="downloadPdf('${pdfUrl}', '${bookTitle}')" class="btn btn-secondary">
                    Скачать PDF
                </button>
                <button onclick="showPdfModal('${pdfUrl}', '${bookTitle}')" class="btn btn-secondary">
                    Открыть здесь
                </button>
            </div>
        </div>
    `;
    
    const existingFallback = document.querySelector('.pdf-fallback');
    if (existingFallback) {
        existingFallback.innerHTML = fallbackHtml;
    } else {
        const fallbackDiv = document.createElement('div');
        fallbackDiv.className = 'pdf-fallback';
        fallbackDiv.innerHTML = fallbackHtml;
        document.querySelector('.book-actions').appendChild(fallbackDiv);
    }
}

// Показать ошибку PDF
function showPdfError(message) {
    const errorHtml = `
        <div style="text-align: center; padding: 1rem; background: #fef2f2; border-radius: 8px; margin-top: 1rem;">
            <p style="color: #dc2626; margin: 0;">❌ ${message}</p>
        </div>
    `;
    
    const existingError = document.querySelector('.pdf-error');
    if (existingError) {
        existingError.innerHTML = errorHtml;
    } else {
        const errorDiv = document.createElement('div');
        errorDiv.className = 'pdf-error';
        errorDiv.innerHTML = errorHtml;
        document.querySelector('.book-actions').appendChild(errorDiv);
        
        // Автоматически убираем сообщение через 5 секунд
        setTimeout(() => {
            errorDiv.remove();
        }, 5000);
    }
}

// Модальное окно с PDF просмотрщиком
function showPdfModal(pdfUrl, bookTitle) {
    // Убираем предыдущие модальные окна
    const existingModal = document.querySelector('.pdf-modal');
    if (existingModal) {
        existingModal.remove();
    }
    
    // Создаем модальное окно
    const modal = document.createElement('div');
    modal.className = 'pdf-modal';
    modal.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: rgba(0, 0, 0, 0.8);
        z-index: 10000;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        box-sizing: border-box;
    `;
    
    modal.innerHTML = `
        <div class="pdf-modal-content" style="background: white; border-radius: 12px; width: 100%; height: 100%; max-width: 1200px; display: flex; flex-direction: column; box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1);">
            <div class="pdf-modal-header" style="padding: 1rem 1.5rem; border-bottom: 1px solid #e5e7eb; display: flex; justify-content: space-between; align-items: center; flex-shrink: 0;">
                <h3 style="margin: 0; color: #1e293b; font-size: 1.2rem;">${escapeHtml(bookTitle)}</h3>
                <button class="close-modal" onclick="this.closest('.pdf-modal').remove()" style="background: none; border: none; font-size: 1.5rem; cursor: pointer; color: #6b7280; padding: 5px; border-radius: 50%; width: 40px; height: 40px; display: flex; align-items: center; justify-content: center;">×</button>
            </div>
            <div class="pdf-modal-body" style="flex: 1; border-radius: 0 0 12px 12px; overflow: hidden;">
                <iframe src="${pdfUrl}" style="width: 100%; height: 100%; border: none;"></iframe>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
    
    // Закрытие по клику вне модалки
    modal.addEventListener('click', function(e) {
        if (e.target === modal) {
            modal.remove();
        }
    });
    
    // Закрытие по ESC
    const closeModal = function(e) {
        if (e.key === 'Escape') {
            modal.remove();
            document.removeEventListener('keydown', closeModal);
        }
    };
    document.addEventListener('keydown', closeModal);
}

// Скачать PDF
function downloadPdf(pdfUrl, bookTitle) {
    const link = document.createElement('a');
    link.href = pdfUrl;
    link.download = `${bookTitle.replace(/[^a-zа-яё0-9]/gi, '_')}.pdf`;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

// Отображение ошибки на странице книги
function displayErrorMessage(message) {
    const descriptionText = document.querySelector('.description-text');
    if (descriptionText) {
        descriptionText.innerHTML = `<span style="color: #ef4444;">${message}</span>`;
    }
    
    const bookActions = document.querySelector('.book-actions');
    if (bookActions) {
        bookActions.innerHTML += `
            <button onclick="loadBookDetails()" class="btn btn-primary" style="margin-top: 10px;">
                Попробовать снова
            </button>
        `;
    }
}

// Функция для безопасного отображения HTML
function escapeHtml(unsafe) {
    if (!unsafe) return '';
    return unsafe
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

// Инициализация страницы книги
document.addEventListener('DOMContentLoaded', function() {
    const bookId = getBookIdFromUrl();
    if (bookId) {
        loadBookDetails();
    } else {
        displayErrorMessage('Книга не найдена');
    }
});

// Добавляем функции в глобальную область видимости
window.loadBookDetails = loadBookDetails;
window.openPdf = openPdf;
window.showPdfModal = showPdfModal;
window.downloadPdf = downloadPdf;