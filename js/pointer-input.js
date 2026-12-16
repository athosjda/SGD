/* ==========================================================================
   SGD — Pointer Input (js/pointer-input.js)
   Captura e roteamento unificado via Pointer Events API:
   - Mouse: preserva 100% do fluxo desktop no modo Editar + suporta Traço/Laço/X
   - Dedo (touch): pan/pinça nativos, edição no modo Editar e toque prolongado
     para abrir o menu de contexto no iPad/tablet
   - Caneta (pen / Apple Pencil): desenho à mão livre (círculo, aresta, laço),
     seleção por laço / movimentação no modo Seleção, X no modo Excluir e
     toque prolongado para menu de contexto
   ========================================================================== */

(function (global) {
    'use strict';

    global.SGD = global.SGD || {};

    const LONG_PRESS_MS = 480;
    const LONG_PRESS_MOVE_TOLERANCE = 10;
    const ERASE_PENDING_MS = 1100;

    class PointerInput {
        constructor(containerEl, editor, inkLayer, recognizer, callbacks) {
            this.container = containerEl;
            this.editor = editor;
            this.ink = inkLayer;
            this.recognizer = recognizer;
            this.cb = callbacks || {};

            this.toolMode = 'edit'; // 'edit' | 'ink' | 'select' | 'erase'
            this.activePointers = new Map();

            // Estado do traço capturado atual
            this.captured = null; // { pointerId, pointerType, kind, points, startX, startY }

            // Estado do toque prolongado (menu contextual no touch/pen)
            this.longPress = null; // { pointerId, startX, startY, target, timerId, fired }

            // 1ª perna pendente de um gesto X (2 traços)
            this.pendingErase = null; // { points, expiresAt }

            this._bind();
        }

        setToolMode(mode) {
            this.toolMode = mode;
            this._cancelCapture();
            this._cancelLongPress();
            this._clearPendingErase(false);
        }

        getToolMode() {
            return this.toolMode;
        }

        _getLocalPoint(e) {
            const rect = this.container.getBoundingClientRect();
            return {
                x: e.clientX - rect.left,
                y: e.clientY - rect.top,
                pressure: typeof e.pressure === 'number' && e.pressure > 0 ? e.pressure : 0.5
            };
        }

        _shouldInterceptStroke(pointerType, localPoint) {
            // Se o pincel de papéis estiver ativo, deixa clique/toque pintar direto em G
            if (typeof this.cb.isRoleBrushActive === 'function' && this.cb.isRoleBrushActive()) {
                return null;
            }

            if (this.toolMode === 'erase') {
                return 'erase';
            }

            if (this.toolMode === 'ink') {
                return 'draw';
            }

            if (this.toolMode === 'select') {
                // No modo Seleção: tocar sobre um nó permite arrastar o nó (ou o subgrafo inteiro!)
                const hitNode = this.editor.hitTestNode(localPoint.x, localPoint.y, 6);
                if (hitNode) return null;
                return 'lasso';
            }

            // Modo 'edit':
            // - Mouse: mantém 100% das interações nativas de desktop
            // - Touch: mantém edição por toque + pan/pinça nativos do Cytoscape
            // - Caneta (Apple Pencil): desenha traços livres automaticamente!
            if (pointerType === 'pen') {
                return 'draw';
            }

            return null;
        }

        _startLongPress(e, localPoint) {
            this._cancelLongPress();
            // Toque prolongado abre menu contextual para dedo (touch) e caneta (pen)
            if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;

            const hit = this.editor.hitTestElement(localPoint.x, localPoint.y, 12);
            if (!hit) return;

            this.ink.startLongPressRing(localPoint.x, localPoint.y, LONG_PRESS_MS);

            const timerId = setTimeout(() => {
                if (!this.longPress || this.longPress.pointerId !== e.pointerId) return;
                this.longPress.fired = true;
                this.ink.cancelLongPressRing();

                // Cancela eventual traço de caneta iniciado e evita tap sintético do Cytoscape
                if (this.captured && this.captured.pointerId === e.pointerId) {
                    this.ink.cancelActiveStroke();
                    this.captured = null;
                    this.editor.setCanvasNavigationLocked(false);
                }
                this.editor.suppressNextCyTap(450);

                if (hit.kind === 'node' && this.cb.onOpenNodeContext) {
                    this.cb.onOpenNodeContext(hit.id, localPoint);
                } else if (hit.kind === 'edge' && this.cb.onOpenEdgeContext) {
                    this.cb.onOpenEdgeContext(hit.id, localPoint);
                }
            }, LONG_PRESS_MS);

            this.longPress = {
                pointerId: e.pointerId,
                startX: localPoint.x,
                startY: localPoint.y,
                target: hit,
                timerId: timerId,
                fired: false
            };
        }

        _cancelLongPress() {
            if (this.longPress) {
                clearTimeout(this.longPress.timerId);
                this.longPress = null;
            }
            this.ink.cancelLongPressRing();
        }

        _cancelCapture() {
            if (this.captured) {
                this.ink.cancelActiveStroke();
                this.captured = null;
            }
            this.editor.setCanvasNavigationLocked(false);
        }

        _clearPendingErase(fadeOut) {
            this.pendingErase = null;
            this.ink.clearPending(fadeOut);
        }

        _handleDrawGesture(points, pointerType) {
            const result = this.recognizer.classifyDrawStroke(points, this.editor);

            if (result.type === 'circle') {
                this.editor.createNodeAtRendered(result.center.x, result.center.y);
                this.ink.flashMarker(result.center.x, result.center.y, 'draw');
                if (this.cb.onToast) this.cb.onToast('Vértice criado pelo círculo.');
                return;
            }

            if (result.type === 'edge') {
                this.editor.createEdge(result.sourceId, result.targetId);
                return;
            }

            if (result.type === 'loop') {
                this.editor.createEdge(result.nodeId, result.nodeId);
                return;
            }

            if (result.type === 'tap') {
                if (result.nodeId) {
                    if (this.cb.onTapNodeFallback) {
                        this.cb.onTapNodeFallback(result.nodeId);
                    }
                } else {
                    // Toque rápido com caneta/modo traço na tela vazia cria vértice
                    this.editor.createNodeAtRendered(result.point.x, result.point.y);
                }
                return;
            }

            if (pointerType === 'pen' && this.cb.onToast) {
                this.cb.onToast('Desenhe um círculo para nó ou ligue dois nós para aresta.');
            }
        }

        _handleLassoGesture(points, pointerType) {
            const result = this.recognizer.classifyLasso(points, this.editor);

            if (result.type === 'tap') {
                this.editor.clearSubgraphSelection(false);
                return;
            }

            if (result.type === 'lasso') {
                if (result.nodeIds.length > 0) {
                    this.editor.selectSubgraph(result.nodeIds);
                    if (this.cb.onToast) {
                        const n = result.nodeIds.length;
                        this.cb.onToast(`${n} ${n === 1 ? 'vértice selecionado' : 'vértices selecionados'} pelo laço.`);
                    }
                } else if (pointerType === 'pen' && points.length >= 2) {
                    // Na caneta no modo Seleção, um arrasto aberto sem envolver nós navega na lousa
                    const dx = points[points.length - 1].x - points[0].x;
                    const dy = points[points.length - 1].y - points[0].y;
                    this.editor.panBy(dx, dy);
                } else {
                    this.editor.clearSubgraphSelection(false);
                }
            }
        }

        _handleEraseGesture(points) {
            const now = performance.now();
            const pendingPts = (this.pendingErase && now < this.pendingErase.expiresAt)
                ? this.pendingErase.points
                : null;

            const result = this.recognizer.classifyErase(points, pendingPts, this.editor);

            if (result.type === 'erase-x') {
                this._clearPendingErase(true);
                if (result.target) {
                    if (result.target.kind === 'node') {
                        this.editor.removeNode(result.target.id);
                        this.ink.flashMarker(result.point.x, result.point.y, 'erase');
                        if (this.cb.onToast) this.cb.onToast(`Vértice ${result.target.id} removido pelo X.`);
                    } else if (result.target.kind === 'edge') {
                        this.editor.removeEdge(result.target.id);
                        this.ink.flashMarker(result.point.x, result.point.y, 'erase');
                        if (this.cb.onToast) this.cb.onToast('Aresta removida pelo X.');
                    }
                } else if (this.cb.onToast) {
                    this.cb.onToast('Desenhe o X sobre um vértice ou aresta para remover.');
                }
                return { keepPending: false };
            }

            if (result.type === 'erase-pending') {
                this.pendingErase = {
                    points: result.points,
                    expiresAt: now + ERASE_PENDING_MS
                };
                return { keepPending: true, pendingMs: ERASE_PENDING_MS };
            }

            return { keepPending: false };
        }

        _bind() {
            const el = this.container;

            this._onPointerDown = (e) => {
                // Ignora botões secundários do mouse (botão direito segue fluxo nativo do desktop)
                if (e.pointerType === 'mouse' && e.button !== 0) return;

                const pt = this._getLocalPoint(e);
                this.activePointers.set(e.pointerId, { pointerType: e.pointerType, x: pt.x, y: pt.y });

                // Multi-toque (pinça para zoom no iPad): cancela traços/long-press e libera Cytoscape
                if (this.activePointers.size > 1) {
                    this._cancelLongPress();
                    this._cancelCapture();
                    return;
                }

                // Fecha menus abertos ao iniciar nova interação
                if (this.cb.onPointerStart) this.cb.onPointerStart();

                // Inicia monitoramento de toque prolongado (menu de contexto em touch/pen)
                if (this.toolMode !== 'erase') {
                    this._startLongPress(e, pt);
                }

                const strokeKind = this._shouldInterceptStroke(e.pointerType, pt);
                if (!strokeKind) return;

                // Intercepta para desenhar na camada de tinta sem acionar pan/drag/tap do Cytoscape
                this.editor.setCanvasNavigationLocked(true);
                e.stopImmediatePropagation();
                e.stopPropagation();
                e.preventDefault();

                try {
                    el.setPointerCapture(e.pointerId);
                } catch (_) {
                    // Alguns navegadores não suportam capture para certos ponteiros sintéticos
                }

                this.captured = {
                    pointerId: e.pointerId,
                    pointerType: e.pointerType,
                    kind: strokeKind,
                    points: [pt],
                    startX: pt.x,
                    startY: pt.y
                };
                this.ink.beginStroke(pt, strokeKind);
            };

            this._onPointerMove = (e) => {
                if (!this.activePointers.has(e.pointerId)) return;
                const pt = this._getLocalPoint(e);
                this.activePointers.set(e.pointerId, { pointerType: e.pointerType, x: pt.x, y: pt.y });

                // Cancela long-press se o dedo/caneta se moveu
                if (this.longPress && this.longPress.pointerId === e.pointerId && !this.longPress.fired) {
                    const moved = Math.hypot(pt.x - this.longPress.startX, pt.y - this.longPress.startY);
                    if (moved > LONG_PRESS_MOVE_TOLERANCE) {
                        this._cancelLongPress();
                    }
                }

                if (!this.captured || this.captured.pointerId !== e.pointerId) return;

                e.stopImmediatePropagation();
                e.stopPropagation();
                e.preventDefault();

                this.captured.points.push(pt);
                this.ink.appendPoint(pt);
            };

            this._onPointerUpOrCancel = (e) => {
                this.activePointers.delete(e.pointerId);

                const wasLongPressFired = this.longPress && this.longPress.pointerId === e.pointerId && this.longPress.fired;
                if (this.longPress && this.longPress.pointerId === e.pointerId) {
                    this._cancelLongPress();
                }

                if (wasLongPressFired) {
                    if (this.cb.onLongPressRelease) this.cb.onLongPressRelease();
                    this.editor.setCanvasNavigationLocked(false);
                    e.stopImmediatePropagation();
                    e.stopPropagation();
                    e.preventDefault();
                    return;
                }

                if (!this.captured || this.captured.pointerId !== e.pointerId) return;

                e.stopImmediatePropagation();
                e.stopPropagation();
                e.preventDefault();

                const cap = this.captured;
                this.captured = null;
                this.editor.setCanvasNavigationLocked(false);

                if (e.type === 'pointercancel') {
                    this.ink.cancelActiveStroke();
                    return;
                }

                this.editor.suppressNextCyTap(350);

                if (cap.kind === 'erase') {
                    const eraseOutcome = this._handleEraseGesture(cap.points);
                    this.ink.endStroke(eraseOutcome);
                } else if (cap.kind === 'lasso') {
                    this.ink.endStroke({ duration: 220 });
                    this._handleLassoGesture(cap.points, cap.pointerType);
                } else {
                    this.ink.endStroke({ duration: 240 });
                    this._handleDrawGesture(cap.points, cap.pointerType);
                }
            };

            // No iPadOS Safari, o Cytoscape escuta eventos legados touch*/mouse* em paralelo
            // aos Pointer Events. Bloqueamos esses eventos durante traços capturados (ou toque
            // único de Apple Pencil em modo de desenho/exclusão) para nunca arrastar a lousa junto.
            this._blockLegacyTouch = (e) => {
                if (e.touches && e.touches.length > 1) {
                    // Multi-toque (pinça para zoom): libera o Cytoscape imediatamente
                    this._cancelLongPress();
                    this._cancelCapture();
                    return;
                }

                const touch = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]);
                const isStylus = Boolean(touch && touch.touchType === 'stylus');

                let shouldBlock = this.captured !== null;
                if (!shouldBlock && e.type === 'touchstart' && touch) {
                    const rect = this.container.getBoundingClientRect();
                    const pt = { x: touch.clientX - rect.left, y: touch.clientY - rect.top };
                    const pType = isStylus ? 'pen' : 'touch';
                    if (this._shouldInterceptStroke(pType, pt) !== null) {
                        shouldBlock = true;
                        this.editor.setCanvasNavigationLocked(true);
                    }
                }

                if (shouldBlock) {
                    e.stopImmediatePropagation();
                    e.stopPropagation();
                    if (e.cancelable) e.preventDefault();
                }
            };

            this._blockLegacyMouse = (e) => {
                if (this.captured !== null) {
                    e.stopImmediatePropagation();
                    e.stopPropagation();
                    if (e.cancelable) e.preventDefault();
                }
            };

            el.addEventListener('pointerdown', this._onPointerDown, { capture: true });
            el.addEventListener('pointermove', this._onPointerMove, { capture: true });
            el.addEventListener('pointerup', this._onPointerUpOrCancel, { capture: true });
            el.addEventListener('pointercancel', this._onPointerUpOrCancel, { capture: true });

            el.addEventListener('touchstart', this._blockLegacyTouch, { capture: true, passive: false });
            el.addEventListener('touchmove', this._blockLegacyTouch, { capture: true, passive: false });
            el.addEventListener('touchend', this._blockLegacyTouch, { capture: true, passive: false });
            el.addEventListener('touchcancel', this._blockLegacyTouch, { capture: true, passive: false });

            el.addEventListener('mousedown', this._blockLegacyMouse, { capture: true });
            el.addEventListener('mousemove', this._blockLegacyMouse, { capture: true });
            el.addEventListener('mouseup', this._blockLegacyMouse, { capture: true });
        }
    }

    global.SGD.PointerInput = PointerInput;
})(window);
