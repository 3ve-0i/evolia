
// =====================================
// 1. عناصر المهام
// =====================================

const taskInput = document.getElementById("taskInput");
const taskCategory = document.getElementById("taskCategory");
const addTaskButton = document.getElementById("addTaskButton");
const taskList = document.getElementById("taskList");
const completedCount = document.getElementById("completedCount");

// =====================================
// 2. إعدادات التخزين
// =====================================

const TASKS_KEY = "evoliaTasks";
const HISTORY_KEY = "evoliaHistory";
const CURRENT_DAY_KEY = "evoliaCurrentDay";

let tasks = [];
let history = [];
let currentDay = null;

// =====================================
// 3. الحصول على تاريخ اليوم بتوقيت السعودية
// =====================================

function getSaudiDate() {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Riyadh",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(new Date());

    const year = parts.find(p => p.type === "year").value;
    const month = parts.find(p => p.type === "month").value;
    const day = parts.find(p => p.type === "day").value;

    return `${year}-${month}-${day}`;
}

// =====================================
// 4. حفظ البيانات
// =====================================

function saveTasks() {
    localStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
}

function saveHistory() {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
}

function saveCurrentDay() {
    localStorage.setItem(CURRENT_DAY_KEY, JSON.stringify(currentDay));
}

// =====================================
// 5. إنشاء سجل يوم جديد
// =====================================

function createDailyRecord(date) {
    return {
        date: date,
        tasks: tasks.map(task => ({
            id: task.id,
            text: task.text,
            category: task.category || "Study",
            completed: Boolean(task.completed),
            deleted: false
        }))
    };
}

// =====================================
// 6. البحث عن مهمة داخل سجل اليوم
// =====================================

function findDailyTask(taskId) {
    if (!currentDay) return null;

    return currentDay.tasks.find(
        task => task.id === taskId
    );
}

// =====================================
// 7. حفظ تغييرات اليوم
// =====================================

function saveDailyChanges() {
    saveTasks();
    saveCurrentDay();
}

// =====================================
// 8. إغلاق اليوم السابق وبدء يوم جديد
// =====================================

function checkNewDay() {
    const today = getSaudiDate();

    if (currentDay && currentDay.date === today) {
        return;
    }

    // حفظ سجل اليوم السابق
    if (currentDay) {
        const deletedCurrentHistoryDate = localStorage.getItem(
            "evoliaDeletedCurrentHistoryDate"
        );

        if (currentDay.date !== deletedCurrentHistoryDate) {
            const oldRecordIndex = history.findIndex(
                record => record.date === currentDay.date
            );

            if (oldRecordIndex === -1) {
                history.push(currentDay);
            } else {
                history[oldRecordIndex] = currentDay;
            }

            saveHistory();
        }

        if (deletedCurrentHistoryDate) {
            localStorage.removeItem("evoliaDeletedCurrentHistoryDate");
        }
    }

    // إزالة التشطيب من جميع المهام الحالية
    tasks.forEach(task => {
        task.completed = false;
    });

    saveTasks();

    // إنشاء سجل اليوم الجديد
    currentDay = createDailyRecord(today);

    saveCurrentDay();

    displayTasks();
}

// =====================================
// 9. تحديث حالة المهمة في السجل
// =====================================

function updateDailyTask(task) {
    let dailyTask = findDailyTask(task.id);

    if (!dailyTask) {
        dailyTask = {
            id: task.id,
            text: task.text,
            category: task.category || "Study",
            completed: Boolean(task.completed),
            deleted: false
        };

        currentDay.tasks.push(dailyTask);
    }

    dailyTask.text = task.text;
    dailyTask.category = task.category || "Study";
    dailyTask.completed = Boolean(task.completed);
}

// =====================================
// 10. تحديث عداد المهام
// =====================================

function updateCounter() {
    const allTasks = tasks.length;

    const completedTasks = tasks.filter(
        task => task.completed
    ).length;

    if (completedCount) {
        completedCount.textContent =
            completedTasks + " / " + allTasks;
    }
}

// =====================================
// 11. عرض المهام
// =====================================

function displayTasks() {
    if (!taskList) return;

    taskList.innerHTML = "";

    tasks.forEach(function(task) {
        const newTask = document.createElement("li");

        newTask.classList.toggle(
            "completed",
            task.completed
        );

        const taskName = document.createElement("span");
        taskName.textContent = task.text;
        taskName.className = "task-name";

        // الضغط على اسم المهمة لتغيير حالتها
        taskName.addEventListener("click", function() {
            task.completed = !task.completed;

            updateDailyTask(task);
            saveDailyChanges();

            displayTasks();
        });

        const categoryLabel = document.createElement("span");
        categoryLabel.textContent = task.category || "Study";
        categoryLabel.className = "category-label";

        // زر الحذف
        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Delete";

        deleteButton.addEventListener("click", function() {
            const dailyTask = findDailyTask(task.id);

            // الاحتفاظ بالمهمة في السجل حتى بعد حذفها
            if (dailyTask) {
                dailyTask.deleted = true;
            }

            tasks = tasks.filter(
                item => item.id !== task.id
            );

            saveDailyChanges();

            displayTasks();
        });

        newTask.appendChild(taskName);
        newTask.appendChild(categoryLabel);
        newTask.appendChild(deleteButton);

        taskList.appendChild(newTask);
    });

    updateCounter();
}

// =====================================
// 12. إضافة مهمة جديدة
// =====================================

if (addTaskButton) {
    addTaskButton.addEventListener("click", function() {
        const taskText = taskInput.value.trim();

        if (taskText === "") {
            showNotification("Please write a task first!");
            return;
        }

        const newTask = {
            id: Date.now(),
            text: taskText,
            category: taskCategory.value,
            completed: false
        };

        tasks.push(newTask);

        // إضافتها إلى سجل اليوم أيضًا
        updateDailyTask(newTask);

        saveDailyChanges();
        displayTasks();

        taskInput.value = "";
    });
}

// =====================================
// 13. تحميل المهام والسجل
// =====================================

function loadTasks() {
    try {
        const savedTasks = JSON.parse(
            localStorage.getItem(TASKS_KEY) || "[]"
        );

        const savedHistory = JSON.parse(
            localStorage.getItem(HISTORY_KEY) || "[]"
        );

        const savedCurrentDay = JSON.parse(
            localStorage.getItem(CURRENT_DAY_KEY) || "null"
        );

        tasks = Array.isArray(savedTasks) ? savedTasks : [];
        history = Array.isArray(savedHistory) ? savedHistory : [];
        currentDay = savedCurrentDay;

    } catch (error) {
        showNotification("There was a problem loading your saved data.");

        tasks = [];
        history = [];
        currentDay = null;
    }

    // التأكد من أن المهام القديمة تحتوي على حالة إنجاز
    tasks.forEach(task => {
        if (typeof task.completed !== "boolean") {
            task.completed = false;
        }
    });

    // التأكد من وجود سجل اليوم
    if (!currentDay) {
        currentDay = createDailyRecord(getSaudiDate());
        saveCurrentDay();
    }

    // إذا تغير اليوم، يتم حفظ اليوم السابق والبدء من جديد
    checkNewDay();

    saveTasks();
    displayTasks();
}

// =====================================
// 14. تشغيل الموقع وفحص منتصف الليل
// =====================================

loadTasks();

// فحص تغير التاريخ كل 15 ثانية
setInterval(checkNewDay, 15000);
