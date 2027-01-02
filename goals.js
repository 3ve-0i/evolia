const noteTitleInput = document.getElementById("noteTitleInput");
const addNoteButton = document.getElementById("addNoteButton");
const goalList = document.getElementById("goalList");

const goalProgressPercentage = document.getElementById("goalProgressPercentage");
const goalProgressFill = document.getElementById("goalProgressFill");
const goalProgressCount = document.getElementById("goalProgressCount");

const NOTES_KEY = "evoliaGoalNotes";
const GOALS_KEY = "evoliaGoals";

let notes = [];
let goals = [];
const openNotes = new Set();

function saveNotes() {
    localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
}

function saveGoals() {
    localStorage.setItem(GOALS_KEY, JSON.stringify(goals));
}

function isValidDate(year, month, day) {
    const y = Number(year);
    const m = Number(month);
    const d = Number(day);

    if (
        !year || !month || !day ||
        !Number.isInteger(y) ||
        !Number.isInteger(m) ||
        !Number.isInteger(d) ||
        y < 2026 || y > 2100 ||
        m < 1 || m > 12 ||
        d < 1 || d > 31
    ) {
        return false;
    }

    const date = new Date(y, m - 1, d);
    return date.getFullYear() === y &&
        date.getMonth() === m - 1 &&
        date.getDate() === d;
}

function getCountdown(deadline) {
    if (!deadline) {
        return "";
    }

    const parts = deadline.split("-").map(Number);
    const deadlineDate = new Date(
        parts[0],
        parts[1] - 1,
        parts[2],
        23, 59, 59
    );
    const difference = deadlineDate.getTime() - Date.now();

    if (difference <= 0) {
        return "Deadline has passed";
    }

    const days = Math.floor(difference / 86400000);
    const hours = Math.floor((difference % 86400000) / 3600000);
    const minutes = Math.floor((difference % 3600000) / 60000);
    const seconds = Math.floor((difference % 60000) / 1000);

    return days + " Days " +
        hours + " Hours " +
        minutes + " Minutes " +
        seconds + " Seconds";
}

function updateGoalProgress() {
    const totalGoals = goals.length;
    const completedGoals = goals.filter(goal => goal.completed).length;
    const percentage = totalGoals > 0
        ? Math.round((completedGoals / totalGoals) * 100)
        : 0;

    goalProgressPercentage.textContent = percentage + "%";
    goalProgressFill.style.width = percentage + "%";
    goalProgressCount.textContent =
        completedGoals + " / " + totalGoals + " Goals Completed";
}

function createGoalInput(noteId) {
    const input = document.createElement("div");
    input.className = "goal-input";

    const goalText = document.createElement("input");
    goalText.type = "text";
    goalText.placeholder = "Write your goal...";

    const dateInputs = document.createElement("div");
    dateInputs.className = "date-inputs goal-date-fields";
    dateInputs.setAttribute("aria-label", "Optional deadline");

    const fields = [
        { label: "Year (optional)", placeholder: "YYYY", min: "2026", max: "2100", className: "goal-year" },
        { label: "Month (optional)", placeholder: "MM", min: "1", max: "12", className: "goal-month" },
        { label: "Day (optional)", placeholder: "DD", min: "1", max: "31", className: "goal-day" }
    ];

    const dateFieldElements = {};

    fields.forEach(function(field, index) {
        const wrapper = document.createElement("div");
        const id = "note-" + noteId + "-" + field.className;
        const label = document.createElement("label");
        label.htmlFor = id;
        label.textContent = field.label;

        const dateField = document.createElement("input");
        dateField.type = "number";
        dateField.id = id;
        dateField.className = field.className;
        dateField.placeholder = field.placeholder;
        dateField.min = field.min;
        dateField.max = field.max;

        wrapper.appendChild(label);
        wrapper.appendChild(dateField);
        dateInputs.appendChild(wrapper);
        dateFieldElements[index] = dateField;
    });

    const addButton = document.createElement("button");
    addButton.textContent = "Add Goal";

    goalText.addEventListener("input", function() {
        dateInputs.classList.toggle("visible", goalText.value.trim() !== "");
    });

    goalText.addEventListener("focus", function() {
        if (goalText.value.trim() !== "") {
            dateInputs.classList.add("visible");
        }
    });

    function addGoal() {
        const text = goalText.value.trim();
        const year = dateFieldElements[0].value;
        const month = dateFieldElements[1].value;
        const day = dateFieldElements[2].value;
        const dateValues = [year, month, day];
        const filledDateFields = dateValues.filter(value => value !== "").length;

        if (text === "") {
            showNotification("Please write your goal first!");
            return;
        }

        if (filledDateFields > 0 && filledDateFields < 3) {
            showNotification("Please complete all date fields or leave them empty!");
            return;
        }

        if (filledDateFields === 3 && !isValidDate(year, month, day)) {
            showNotification("Please enter a valid date or leave the date fields empty!");
            return;
        }

        const deadline = filledDateFields === 3
            ? year + "-" + month.padStart(2, "0") + "-" + day.padStart(2, "0")
            : null;

        goals.push({
            id: Date.now(),
            text: text,
            deadline: deadline,
            noteId: noteId,
            completed: false
        });

        saveGoals();
        displayGoals();
    }

    addButton.addEventListener("click", addGoal);
    goalText.addEventListener("keydown", function(event) {
        if (event.key === "Enter") {
            addGoal();
        }
    });

    input.appendChild(goalText);
    input.appendChild(dateInputs);
    input.appendChild(addButton);
    return input;
}

function displayGoals() {
    goalList.innerHTML = "";

    notes.forEach(function(note) {
        const noteCard = document.createElement("section");
        noteCard.className = "goal-note-card";
        if (openNotes.has(note.id)) {
            noteCard.classList.add("open");
        }

        const noteHeader = document.createElement("div");
        noteHeader.className = "goal-note-header";

        const noteToggle = document.createElement("button");
        noteToggle.type = "button";
        noteToggle.className = "goal-note-toggle";

        const noteTitle = document.createElement("h3");
        noteTitle.textContent = note.title;
        noteToggle.appendChild(noteTitle);
        noteToggle.addEventListener("click", function() {
            const isOpen = noteCard.classList.toggle("open");
            if (isOpen) {
                openNotes.add(note.id);
            } else {
                openNotes.delete(note.id);
            }
        });

        const deleteNoteButton = document.createElement("button");
        deleteNoteButton.className = "delete-note-button";
        deleteNoteButton.textContent = "Delete Note";
        deleteNoteButton.addEventListener("click", function() {
            notes = notes.filter(item => item.id !== note.id);
            goals = goals.filter(goal => goal.noteId !== note.id);
            openNotes.delete(note.id);
            saveNotes();
            saveGoals();
            displayGoals();
        });

        noteHeader.appendChild(noteToggle);
        noteHeader.appendChild(deleteNoteButton);
        noteCard.appendChild(noteHeader);

        const noteBody = document.createElement("div");
        noteBody.className = "goal-note-body";
        noteBody.appendChild(createGoalInput(note.id));

        const noteGoals = document.createElement("ul");
        noteGoals.className = "goal-category-list";

        goals.filter(goal => goal.noteId === note.id).forEach(function(goal) {
            const goalItem = document.createElement("li");
            const goalCard = document.createElement("div");
            goalCard.className = "goal-card";

            const goalHeading = document.createElement("div");
            goalHeading.className = "goal-heading";

            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.className = "goal-checkbox";
            checkbox.checked = goal.completed;

            const goalTitle = document.createElement("span");
            goalTitle.className = "goal-title";
            goalTitle.textContent = goal.text;

            if (goal.completed) {
                goalTitle.classList.add("completed");
            }

            checkbox.addEventListener("change", function() {
                goal.completed = checkbox.checked;
                saveGoals();
                displayGoals();
            });

            goalHeading.appendChild(checkbox);
            goalHeading.appendChild(goalTitle);

            const deleteButton = document.createElement("button");
            deleteButton.textContent = "Delete";
            deleteButton.addEventListener("click", function() {
                goals = goals.filter(item => item.id !== goal.id);
                saveGoals();
                displayGoals();
            });

            goalCard.appendChild(goalHeading);
            if (goal.deadline) {
                const date = document.createElement("div");
                date.className = "goal-deadline";
                date.textContent = "Deadline: " + goal.deadline;

                const countdown = document.createElement("div");
                countdown.className = "countdown";
                countdown.dataset.deadline = goal.deadline;
                countdown.textContent = getCountdown(goal.deadline);

                goalCard.appendChild(date);
                goalCard.appendChild(countdown);
            }
            goalCard.appendChild(deleteButton);
            goalItem.appendChild(goalCard);
            noteGoals.appendChild(goalItem);
        });

        noteBody.appendChild(noteGoals);
        noteCard.appendChild(noteBody);
        goalList.appendChild(noteCard);
    });

    updateGoalProgress();
}

function addNote() {
    const title = noteTitleInput.value.trim();

    if (title === "") {
        showNotification("Please write a note title first!");
        return;
    }

    const duplicate = notes.some(
        note => note.title.toLowerCase() === title.toLowerCase()
    );

    if (duplicate) {
        showNotification("This note title already exists!");
        return;
    }

    notes.push({
        id: String(Date.now()),
        title: title
    });

    saveNotes();
    noteTitleInput.value = "";
    displayGoals();
}

addNoteButton.addEventListener("click", addNote);

noteTitleInput.addEventListener("keydown", function(event) {
    if (event.key === "Enter") {
        addNote();
    }
});

function loadData() {
    try {
        const savedNotes = JSON.parse(
            localStorage.getItem(NOTES_KEY) || "[]"
        );
        notes = Array.isArray(savedNotes) ? savedNotes : [];
    } catch {
        notes = [];
    }

    try {
        const savedGoals = JSON.parse(
            localStorage.getItem(GOALS_KEY) || "[]"
        );
        goals = Array.isArray(savedGoals) ? savedGoals : [];
    } catch {
        goals = [];
    }

    if (notes.length === 0) {
        try {
            const oldCategories = JSON.parse(
                localStorage.getItem("evoliaGoalCategories") || "[]"
            );
            if (Array.isArray(oldCategories)) {
                notes = oldCategories.map(function(category) {
                    return {
                        id: category.id,
                        title: category.name
                    };
                });
            }
        } catch {
            notes = [];
        }

        if (notes.length === 0 && goals.length > 0) {
            notes = [{
                id: "general",
                title: "General"
            }];
        }

        let migrated = false;
        goals.forEach(function(goal) {
            if (!goal.noteId) {
                goal.noteId = goal.categoryId || (notes[0] && notes[0].id);
                migrated = true;
            }
        });

        if (migrated) {
            saveGoals();
        }
        saveNotes();
    }

    goals.forEach(function(goal) {
        if (typeof goal.completed !== "boolean") {
            goal.completed = false;
        }
    });

    displayGoals();
}

function updateCountdowns() {
    const countdownElements = document.querySelectorAll(".countdown");
    countdownElements.forEach(function(element) {
        element.textContent = getCountdown(element.dataset.deadline);
    });
}

loadData();
setInterval(updateCountdowns, 1000);
