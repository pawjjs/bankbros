const userInfo = document.getElementById("info")
const loginContainer = document.getElementById("login-container")
const logoutBtn = document.getElementById("logout")
const errorLogin = document.getElementById("errorLogin")
const errorRegister = document.getElementById("errorRegister")

const registerContainer = document.getElementById("register-container")
const noAccount = document.getElementById("noAccount")
const haveAccount = document.getElementById("haveAccount")

registerContainer.style.display = "none"
errorLogin.style.display = "none"
errorRegister.style.display = "none"
let accessToken = null;


noAccount.addEventListener("click", (e) => {
    loginContainer.style.display = "none";
    registerContainer.style.display = "";
    errorLogin.style.display = "none";
    errorRegister.style.display = "none";
    loginContainer.reset();
})

haveAccount.addEventListener("click", (e) => {
    loginContainer.style.display = "";
    registerContainer.style.display = "none";
    errorLogin.style.display = "none";
    errorRegister.style.display = "none";
    registerContainer.reset();
})

function aktualizuj() {
    if (accessToken) {
        userInfo.style.display = ""
        loginContainer.style.display = "none"
    } else {
        userInfo.style.display = "none"
        loginContainer.style.display = ""

    }
}

loginContainer.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("logEmail").value;
    const password = document.getElementById("logPassword").value;
    errorLogin.style.display = "none"

    const response = await fetch("/login", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({email, password})
    });

    if (!response.ok) {
        errorLogin.style.display = "";
        return;
    }
    const data = await response.json()
    accessToken = data.accessToken;
    aktualizuj()

});
logoutBtn.addEventListener("click", e => {
    accessToken = null;
    aktualizuj();
    loginContainer.reset()
})

registerContainer.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("regEmail").value;
    const password = document.getElementById("regPassword").value;
    errorRegister.style.display = "none"

    const response = await fetch("/register", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({email, password})
    });
    const data = await response.json()
    if (!response.ok) {
        errorRegister.textContent = data.error;
        errorRegister.style.display = "";
        return;
    }

    registerContainer.reset();
    registerContainer.style.display = "none";
    loginContainer.style.display = "";
});

aktualizuj()
