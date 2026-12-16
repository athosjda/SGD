/* ==========================================================================
   SGD — Ink Layer (js/ink-layer.js)
   Camada Canvas 2D sobreposta à lousa para renderizar traços em tempo real
   (caneta, laço de seleção, X de exclusão, anel de toque prolongado e fade).
   ========================================================================== */

(function (global) {
    'use strict';

    global.SGD = global.SGD || {};

    class InkLayer {
        constructor(canvasEl) {
            this.canvas = canvasEl;
            this.ctx = canvasEl.getContext('2d');
            this.dpr = Math.min(global.devicePixelRatio || 1, 2);

            this.activeStroke = null;   // { points, style }
            this.pendingStrokes = [];   // Traços aguardando 2º traço (ex.: 1ª perna do X)
            this.fadingStrokes = [];    // { points, style, startTime, duration }
            this.longPressRing = null;  // { x, y, startTime, duration }
            this.rafId = null;

            this.resize();
            this._onResize = () => this.resize();
            global.addEventListener('resize', this._onResize);
        }

        resize() {
            if (!this.canvas) return;
            const rect = this.canvas.parentElement
                ? this.canvas.parentElement.getBoundingClientRect()
                : { width: global.innerWidth, height: global.innerHeight };

            this.dpr = Math.min(global.devicePixelRatio || 1, 2);
            this.width = Math.max(1, Math.floor(rect.width));
            this.height = Math.max(1, Math.floor(rect.height));

            this.canvas.width = Math.floor(this.width * this.dpr);
            this.canvas.height = Math.floor(this.height * this.dpr);
            this.canvas.style.width = `${this.width}px`;
            this.canvas.style.height = `${this.height}px`;
            this.render();
        }

        getPalette(kind) {
            const isDark = document.body.dataset.theme === 'dark';
            if (kind === 'erase') {
                return {
                    color: '#ef4444',
                    fill: null,
                    dashed: false,
                    baseWidth: 3.4
                };
            }
            if (kind === 'lasso') {
                return {
                    color: isDark ? '#60a5fa' : '#2563eb',
                    fill: isDark ? 'rgba(59, 130, 246, 0.14)' : 'rgba(37, 99, 235, 0.1)',
                    dashed: true,
                    baseWidth: 2.2
                };
            }
            return {
                color: isDark ? '#93c5fd' : '#1d4ed8',
                fill: null,
                dashed: false,
                baseWidth: 2.8
            };
        }

        beginStroke(point, kind) {
            this.activeStroke = {
                kind: kind || 'draw',
                points: [point]
            };
            this._ensureLoop();
        }

        appendPoint(point) {
            if (!this.activeStroke) return;
            const pts = this.activeStroke.points;
            const last = pts[pts.length - 1];
            const dx = point.x - last.x;
            const dy = point.y - last.y;
            if (dx * dx + dy * dy < 4) return; // Evita pontos redundantes
            pts.push(point);
            this._ensureLoop();
        }

        endStroke(fadeOptions) {
            const finished = this.activeStroke;
            this.activeStroke = null;

            if (finished && finished.points.length > 1) {
                const opts = fadeOptions || {};
                if (opts.keepPending) {
                    this.pendingStrokes.push({
                        kind: finished.kind,
                        points: finished.points.slice(),
                        expiresAt: performance.now() + (opts.pendingMs || 1100)
                    });
                } else {
                    this.fadingStrokes.push({
                        kind: opts.kindOverride || finished.kind,
                        points: finished.points.slice(),
                        startTime: performance.now(),
                        duration: opts.duration || 260
                    });
                }
            }
            this._ensureLoop();
            return finished ? finished.points : [];
        }

        cancelActiveStroke() {
            this.activeStroke = null;
            this._ensureLoop();
        }

        clearPending(fadeOut) {
            if (fadeOut && this.pendingStrokes.length > 0) {
                const now = performance.now();
                this.pendingStrokes.forEach((s) => {
                    this.fadingStrokes.push({
                        kind: s.kind,
                        points: s.points,
                        startTime: now,
                        duration: 240
                    });
                });
            }
            this.pendingStrokes = [];
            this._ensureLoop();
        }

        flashMarker(x, y, kind) {
            // Anel breve de confirmação visual (ex.: nó criado ou elemento excluído)
            const radius = kind === 'erase' ? 24 : 20;
            const pts = [];
            const segs = 20;
            for (let i = 0; i <= segs; i++) {
                const a = (i / segs) * Math.PI * 2;
                pts.push({ x: x + Math.cos(a) * radius, y: y + Math.sin(a) * radius, pressure: 0.5 });
            }
            this.fadingStrokes.push({
                kind: kind || 'draw',
                points: pts,
                startTime: performance.now(),
                duration: 320
            });
            this._ensureLoop();
        }

        startLongPressRing(x, y, durationMs) {
            this.longPressRing = {
                x: x,
                y: y,
                startTime: performance.now(),
                duration: durationMs || 480
            };
            this._ensureLoop();
        }

        cancelLongPressRing() {
            if (!this.longPressRing) return;
            this.longPressRing = null;
            this._ensureLoop();
        }

        _ensureLoop() {
            if (this.rafId !== null) return;
            const tick = () => {
                this.rafId = null;
                const keepRunning = this.render();
                if (keepRunning) {
                    this.rafId = requestAnimationFrame(tick);
                }
            };
            this.rafId = requestAnimationFrame(tick);
        }

        _drawStroke(points, kind, alpha) {
            if (!points || points.length < 2) return;
            const ctx = this.ctx;
            const pal = this.getPalette(kind);

            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.strokeStyle = pal.color;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            if (pal.dashed) {
                ctx.setLineDash([6, 5]);
            }

            // Preenchimento sutil para seleção por laço (lasso)
            if (pal.fill && points.length >= 3) {
                ctx.beginPath();
                ctx.moveTo(points[0].x, points[0].y);
                for (let i = 1; i < points.length; i++) {
                    ctx.lineTo(points[i].x, points[i].y);
                }
                ctx.closePath();
                ctx.fillStyle = pal.fill;
                ctx.fill();
            }

            // Curva suave com variação sutil de pressão da caneta
            ctx.beginPath();
            ctx.moveTo(points[0].x, points[0].y);
            let pressureSum = 0;
            for (let i = 1; i < points.length - 1; i++) {
                const xc = (points[i].x + points[i + 1].x) / 2;
                const yc = (points[i].y + points[i + 1].y) / 2;
                ctx.quadraticCurveTo(points[i].x, points[i].y, xc, yc);
                pressureSum += points[i].pressure || 0.5;
            }
            const last = points[points.length - 1];
            ctx.lineTo(last.x, last.y);

            const avgPressure = points.length > 2 ? pressureSum / (points.length - 2) : (last.pressure || 0.5);
            ctx.lineWidth = pal.baseWidth + (avgPressure - 0.5) * 2.2;
            ctx.stroke();
            ctx.restore();
        }

        _drawLongPressRing(now) {
            const ring = this.longPressRing;
            if (!ring) return false;

            const elapsed = now - ring.startTime;
            // Só começa a exibir o anel após 110ms para não piscar em toques rápidos
            if (elapsed < 110) return true;

            const progress = Math.min(1, (elapsed - 110) / Math.max(1, ring.duration - 110));
            const ctx = this.ctx;
            const isDark = document.body.dataset.theme === 'dark';

            ctx.save();
            ctx.beginPath();
            ctx.arc(ring.x, ring.y, 26, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
            ctx.strokeStyle = isDark ? '#60a5fa' : '#2563eb';
            ctx.lineWidth = 3;
            ctx.lineCap = 'round';
            ctx.stroke();
            ctx.restore();

            return progress < 1;
        }

        render() {
            const ctx = this.ctx;
            if (!ctx) return false;
            const now = performance.now();

            ctx.save();
            ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
            ctx.clearRect(0, 0, this.width, this.height);

            let needsNextFrame = false;

            // 1. Traços pendentes (1ª perna do X)
            this.pendingStrokes = this.pendingStrokes.filter((s) => {
                if (now >= s.expiresAt) return false;
                const remain = (s.expiresAt - now) / 1100;
                this._drawStroke(s.points, s.kind, Math.max(0.25, Math.min(0.85, remain)));
                needsNextFrame = true;
                return true;
            });

            // 2. Traços em fade-out
            this.fadingStrokes = this.fadingStrokes.filter((s) => {
                const t = (now - s.startTime) / s.duration;
                if (t >= 1) return false;
                this._drawStroke(s.points, s.kind, Math.max(0, 1 - t));
                needsNextFrame = true;
                return true;
            });

            // 3. Traço ativo sendo desenhado
            if (this.activeStroke) {
                this._drawStroke(this.activeStroke.points, this.activeStroke.kind, 0.92);
            }

            // 4. Anel de toque prolongado (iPad / Caneta)
            if (this.longPressRing) {
                if (this._drawLongPressRing(now)) {
                    needsNextFrame = true;
                }
            }

            ctx.restore();
            return needsNextFrame;
        }
    }

    global.SGD.InkLayer = InkLayer;
})(window);
