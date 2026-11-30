document.addEventListener("DOMContentLoaded", () => {

    // Atualiza o ano automaticamente no rodapé
    const anoAtual = new Date().getFullYear();

    document.querySelectorAll("[data-ano-atual]").forEach(elemento => {
        elemento.textContent = anoAtual;
    });


    // Menu de navegação para telas menores
    const botaoMenu = document.querySelector("[data-menu-toggle]");
    const menu = document.querySelector("[data-menu]");

    if (botaoMenu && menu) {

        botaoMenu.addEventListener("click", () => {
            const aberto = menu.classList.toggle("ativo");

            botaoMenu.setAttribute("aria-expanded", aberto);
        });

        // Fecha o menu ao clicar em um link
        menu.querySelectorAll("a").forEach(link => {
            link.addEventListener("click", () => {
                menu.classList.remove("ativo");
                botaoMenu.setAttribute("aria-expanded", "false");
            });
        });
    }


    // Destaca o link correspondente à página atual
    const paginaAtual = window.location.pathname;

    document.querySelectorAll("nav a").forEach(link => {
        const destino = new URL(link.href, window.location.origin).pathname;

        if (destino === paginaAtual) {
            link.classList.add("pagina-atual");
            link.setAttribute("aria-current", "page");
        }
    });

});
