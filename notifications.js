const notificationOverlay = document.createElement("div");
notificationOverlay.className = "notification-overlay";
notificationOverlay.setAttribute("role", "alertdialog");
notificationOverlay.setAttribute("aria-modal", "true");
notificationOverlay.setAttribute("aria-labelledby", "notificationTitle");
notificationOverlay.setAttribute("aria-describedby", "notificationMessage");

const notificationBox = document.createElement("div");
notificationBox.className = "notification-box";

const notificationIcon = document.createElement("div");
notificationIcon.className = "notification-icon";
notificationIcon.setAttribute("aria-hidden", "true");
notificationIcon.textContent = "i";

const notificationTitle = document.createElement("h2");
notificationTitle.id = "notificationTitle";
notificationTitle.textContent = "Notice";

const notificationMessage = document.createElement("p");
notificationMessage.id = "notificationMessage";

const notificationButton = document.createElement("button");
notificationButton.className = "notification-button";
notificationButton.type = "button";
notificationButton.textContent = "OK";

notificationBox.append(
    notificationIcon,
    notificationTitle,
    notificationMessage,
    notificationButton
);
notificationOverlay.appendChild(notificationBox);
document.body.appendChild(notificationOverlay);

let notificationReturnFocus = null;

function closeNotification() {
    notificationOverlay.classList.remove("show");

    if (notificationReturnFocus) {
        notificationReturnFocus.focus();
        notificationReturnFocus = null;
    }
}

function showNotification(message) {
    notificationReturnFocus = document.activeElement;
    notificationMessage.textContent = message;
    notificationOverlay.classList.add("show");
    notificationButton.focus();
}

notificationButton.addEventListener("click", closeNotification);

notificationOverlay.addEventListener("click", function(event) {
    if (event.target === notificationOverlay) {
        closeNotification();
    }
});

document.addEventListener("keydown", function(event) {
    if (
        event.key === "Escape" &&
        notificationOverlay.classList.contains("show")
    ) {
        closeNotification();
    }
});
