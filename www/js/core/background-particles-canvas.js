(function () {
        // ============================================================
        // INTERRUPTOR DE PARTÍCULAS (decisión de David, 2026-12-10)
        // Desactivadas: el código se queda en el proyecto pero no se
        // ve ninguna partícula ni corre animación alguna.
        // Para reactivarlas algún día en versión ligera (solo en
        // Inicio, solo con la pestaña visible y sin blur en las
        // tarjetas), basta cambiar false por true en la línea
        // siguiente y subir la versión ?v= del <script> en
        // index.html. No hace falta tocar nada más.
        // ============================================================
        const PARTICULAS_ACTIVAS = false;

        const canvas = document.getElementById('bg-canvas');
        if (!canvas) return;

        if (!PARTICULAS_ACTIVAS) {
            // Sin canvas visible ni animación; el degradado de fondo
            // que pintaba el canvas pasa al body para que el aspecto
            // de la app no cambie.
            canvas.style.display = 'none';
            if (document.body) {
                document.body.style.background =
                    'linear-gradient(to bottom, #0a0f1e, #0f172a, #1e293b, #334155)';
                document.body.style.backgroundAttachment = 'fixed';
            }
            return;
        }

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const prefersReducedMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const isSmallScreen = Math.max(window.innerWidth || 0, window.innerHeight || 0) < 900;
        const cpuCount = Number(navigator.hardwareConcurrency || 0);
        const memGb = Number(navigator.deviceMemory || 0);
        const userAgent = String(navigator.userAgent || '');
        const isAndroidWebView = /Android/i.test(userAgent) && /; wv\)|Version\/[\d.]+\s+Chrome\/[\d.]+\s+Mobile/i.test(userAgent);

        if (prefersReducedMotion) {
            canvas.style.display = 'none';
            return;
        }

        const lowTier = isAndroidWebView || isSmallScreen || (cpuCount > 0 && cpuCount <= 4) || (memGb > 0 && memGb <= 4);
        const particleCount = lowTier ? 28 : 72;
        const targetFps = lowTier ? 18 : 30;
        const frameInterval = 1000 / targetFps;

        let particles = [];
        let rafId = 0;
        let lastFrameTs = 0;

        // Fase 2A: las partículas solo se animan en Inicio (mis-activos) y
        // con la pestaña visible. En el resto de secciones el canvas queda
        // quieto (fondo degradado), sin repintar a 18-30 fps bajo las tarjetas.
        const SECCION_INICIO = 'mis-activos';
        let seccionActual = SECCION_INICIO;
        const seccionActivaInicial = document.querySelector('.tab-content.active');
        if (seccionActivaInicial && seccionActivaInicial.id) {
            seccionActual = seccionActivaInicial.id;
        }

        function debeAnimar() {
            return !document.hidden && seccionActual === SECCION_INICIO;
        }

        function resize() {
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
        }

        class Particle {
            constructor() {
                this.init();
            }
            init() {
                this.x = Math.random() * canvas.width;
                this.y = Math.random() * canvas.height;
                this.size = Math.random() * (lowTier ? 1.6 : 2.2) + 0.5;
                this.speedX = Math.random() * (lowTier ? 0.26 : 0.4) - (lowTier ? 0.13 : 0.2);
                this.speedY = Math.random() * (lowTier ? 0.26 : 0.4) - (lowTier ? 0.13 : 0.2);
            }
            update() {
                this.x += this.speedX;
                this.y += this.speedY;
                if (this.x > canvas.width) this.x = 0;
                if (this.x < 0) this.x = canvas.width;
                if (this.y > canvas.height) this.y = 0;
                if (this.y < 0) this.y = canvas.height;
            }
            draw() {
                ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
                ctx.beginPath();
                ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        function initParticles() {
            particles = [];
            for (let i = 0; i < particleCount; i++) {
                particles.push(new Particle());
            }
        }

        function animate(ts) {
            if (!debeAnimar()) {
                rafId = 0;
                return;
            }

            if (ts - lastFrameTs < frameInterval) {
                rafId = requestAnimationFrame(animate);
                return;
            }

            lastFrameTs = ts;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            for (let i = 0; i < particles.length; i++) {
                particles[i].update();
                particles[i].draw();
            }
            rafId = requestAnimationFrame(animate);
        }

        function startAnimation() {
            if (!rafId && debeAnimar()) {
                rafId = requestAnimationFrame(animate);
            }
        }

        function stopAnimation() {
            if (rafId) {
                cancelAnimationFrame(rafId);
                rafId = 0;
            }
            // Sin esto quedaría congelado el último fotograma de partículas
            // visible en las demás secciones; queda solo el degradado.
            ctx.clearRect(0, 0, canvas.width, canvas.height);
        }

        window.addEventListener('resize', function () {
            resize();
            initParticles();
        }, { passive: true });

        // showTab() avisa al cambiar de sección; el observador cubre
        // cualquier otro cambio de sección que no pase por showTab().
        function actualizarParticulas(idSeccion) {
            if (idSeccion) {
                seccionActual = idSeccion;
            } else {
                const activa = document.querySelector('.tab-content.active');
                if (activa && activa.id) seccionActual = activa.id;
            }
            if (debeAnimar()) {
                startAnimation();
            } else {
                stopAnimation();
            }
        }
        window._actualizarParticulasFondo = actualizarParticulas;

        if (typeof MutationObserver === 'function') {
            const observadorSecciones = new MutationObserver(function () {
                actualizarParticulas();
            });
            document.querySelectorAll('.tab-content').forEach(function (el) {
                observadorSecciones.observe(el, { attributes: true, attributeFilter: ['class'] });
            });
        }

        document.addEventListener('visibilitychange', function () {
            actualizarParticulas();
        });

        resize();
        initParticles();
        actualizarParticulas();
})();
