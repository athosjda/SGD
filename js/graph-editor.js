/* ==========================================================================
   SGD — Graph Editor (js/graph-editor.js)
   Camada de domínio para operações estruturais sobre G = (V, E) em Cytoscape:
   criação/remoção de vértices e arestas, hit-testing em coordenadas da tela,
   seleção de subgrafo (lasso) e arraste coordenado de grupos de vértices.
   ========================================================================== */

(function (global) {
    'use strict';

    global.SGD = global.SGD || {};

    const COLOR_CLASSES = ['color-blue', 'color-emerald', 'color-amber', 'color-red', 'color-violet'];

    function distPointToSegment(px, py, ax, ay, bx, by) {
        const dx = bx - ax;
        const dy = by - ay;
        const lenSq = dx * dx + dy * dy;
        if (lenSq < 1e-6) return Math.hypot(px - ax, py - ay);
        let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
        t = Math.max(0, Math.min(1, t));
        return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    }

    class GraphEditor {
        constructor(cy, callbacks) {
            this.cy = cy;
            this.cb = callbacks || {};
            this.contNode = 0;
            this.selectedSubgraph = new Set();
            this.suppressTapUntil = 0;

            this._dragGroupOrigin = null;
            this._wireGroupDrag();
        }

        _wireGroupDrag() {
            const cy = this.cy;
            cy.on('grab', 'node', (evt) => {
                const node = evt.target;
                if (this.selectedSubgraph.size > 1 && this.selectedSubgraph.has(node.id())) {
                    const p = node.position();
                    const others = [];
                    this.selectedSubgraph.forEach((id) => {
                        if (id !== node.id()) {
                            const other = cy.$id(id);
                            if (other.length) {
                                const op = other.position();
                                others.push({ node: other, startX: op.x, startY: op.y });
                            }
                        }
                    });
                    this._dragGroupOrigin = {
                        leaderId: node.id(),
                        startX: p.x,
                        startY: p.y,
                        others: others
                    };
                } else {
                    this._dragGroupOrigin = null;
                }
            });

            cy.on('drag', 'node', (evt) => {
                if (!this._dragGroupOrigin) return;
                const node = evt.target;
                if (node.id() !== this._dragGroupOrigin.leaderId) return;
                const p = node.position();
                const dx = p.x - this._dragGroupOrigin.startX;
                const dy = p.y - this._dragGroupOrigin.startY;
                this._dragGroupOrigin.others.forEach((item) => {
                    item.node.position({ x: item.startX + dx, y: item.startY + dy });
                });
            });

            cy.on('free', 'node', () => {
                this._dragGroupOrigin = null;
            });
        }

        isDirected() {
            return typeof this.cb.isDirected === 'function' ? this.cb.isDirected() : false;
        }

        getDefaultWeight() {
            return typeof this.cb.getDefaultWeight === 'function' ? this.cb.getDefaultWeight() : 1;
        }

        setNextNodeCounter(val) {
            this.contNode = Math.max(0, Number(val) || 0);
        }

        resetNodeCounter() {
            this.contNode = 0;
        }

        suppressNextCyTap(ms) {
            this.suppressTapUntil = performance.now() + (ms || 350);
        }

        isCyTapSuppressed() {
            return performance.now() < this.suppressTapUntil;
        }

        renderedToModel(rx, ry) {
            const pan = this.cy.pan();
            const zoom = this.cy.zoom();
            return {
                x: (rx - pan.x) / zoom,
                y: (ry - pan.y) / zoom
            };
        }

        getAllNodesScreenPositions() {
            return this.cy.nodes().map((n) => ({
                id: n.id(),
                pos: n.renderedPosition()
            }));
        }

        hitTestNode(rx, ry, extraPad) {
            const pad = extraPad !== undefined ? extraPad : 8;
            let best = null;
            let bestDist = Infinity;

            this.cy.nodes().forEach((n) => {
                const pos = n.renderedPosition();
                const radius = Math.max(16, (n.renderedOuterWidth() || 44) / 2);
                const d = Math.hypot(rx - pos.x, ry - pos.y);
                if (d <= radius + pad && d < bestDist) {
                    bestDist = d;
                    best = { id: n.id(), node: n, renderedPos: pos, radius: radius };
                }
            });

            return best;
        }

        hitTestEdge(rx, ry, tolerance) {
            const tol = tolerance !== undefined ? tolerance : 16;
            let best = null;
            let bestDist = Infinity;

            this.cy.edges().forEach((edge) => {
                const s = edge.source();
                const t = edge.target();
                let d = Infinity;

                if (s.id() === t.id()) {
                    // Laço: verifica proximidade à caixa envolvente do laço fora do centro do nó
                    const bb = edge.renderedBoundingBox({ includeLabels: false });
                    const cx = (bb.x1 + bb.x2) / 2;
                    const cy = (bb.y1 + bb.y2) / 2;
                    const insideBox = rx >= bb.x1 - tol && rx <= bb.x2 + tol
                        && ry >= bb.y1 - tol && ry <= bb.y2 + tol;
                    if (insideBox) {
                        d = Math.min(Math.hypot(rx - cx, ry - cy) * 0.55, tol);
                    }
                } else {
                    const p0 = s.renderedPosition();
                    const p2 = t.renderedPosition();
                    // Amostra curva de Bézier quadrática quando houver ponto de controle (ex.: arcos antiparalelos)
                    const mid = typeof edge.renderedMidpoint === 'function' ? edge.renderedMidpoint() : null;
                    if (mid) {
                        // Aproxima a curva por 4 segmentos passando pelo ponto médio real renderizado
                        const ctrlX = 2 * mid.x - 0.5 * (p0.x + p2.x);
                        const ctrlY = 2 * mid.y - 0.5 * (p0.y + p2.y);
                        let prevX = p0.x;
                        let prevY = p0.y;
                        for (let step = 1; step <= 6; step++) {
                            const u = step / 6;
                            const inv = 1 - u;
                            const qx = inv * inv * p0.x + 2 * inv * u * ctrlX + u * u * p2.x;
                            const qy = inv * inv * p0.y + 2 * inv * u * ctrlY + u * u * p2.y;
                            const segD = distPointToSegment(rx, ry, prevX, prevY, qx, qy);
                            if (segD < d) d = segD;
                            prevX = qx;
                            prevY = qy;
                        }
                    } else {
                        d = distPointToSegment(rx, ry, p0.x, p0.y, p2.x, p2.y);
                    }
                }

                if (d <= tol && d < bestDist) {
                    bestDist = d;
                    best = { id: edge.id(), edge: edge };
                }
            });

            return best;
        }

        hitTestElement(rx, ry, tolerance) {
            const nodeHit = this.hitTestNode(rx, ry, tolerance !== undefined ? tolerance : 10);
            if (nodeHit) {
                return { kind: 'node', id: nodeHit.id, element: nodeHit.node, renderedPos: nodeHit.renderedPos };
            }
            const edgeHit = this.hitTestEdge(rx, ry, tolerance !== undefined ? tolerance : 18);
            if (edgeHit) {
                return { kind: 'edge', id: edgeHit.id, element: edgeHit.edge };
            }
            return null;
        }

        findEdgeId(u, v) {
            const uStr = String(u);
            const vStr = String(v);
            const directed = this.isDirected();
            const found = this.cy.edges().filter((edge) => {
                const s = edge.source().id();
                const t = edge.target().id();
                if (directed) {
                    return s === uStr && t === vStr;
                }
                return (s === uStr && t === vStr) || (s === vStr && t === uStr);
            });
            return found.length > 0 ? found[0].id() : null;
        }

        createNodeAtModel(mx, my) {
            if (this.cb.onBeforeMutate) this.cb.onBeforeMutate();
            const id = String(this.contNode);
            const node = this.cy.add({
                group: 'nodes',
                data: { id: id, customColor: 'default' },
                position: { x: mx, y: my }
            });
            this.contNode++;
            if (this.cb.onSyncUI) this.cb.onSyncUI();
            return node;
        }

        createNodeAtRendered(rx, ry) {
            const model = this.renderedToModel(rx, ry);
            return this.createNodeAtModel(model.x, model.y);
        }

        createEdge(sourceId, targetId, customWeight) {
            const s = String(sourceId);
            const t = String(targetId);
            const isLoop = s === t;
            const existing = this.findEdgeId(s, t);
            if (existing) {
                if (this.cb.onToast) {
                    this.cb.onToast(
                        isLoop
                            ? `Já existe um laço no nó ${t}.`
                            : this.isDirected()
                                ? `Já existe o arco ${s} → ${t}.`
                                : `Já existe uma aresta entre ${s} e ${t}.`
                    );
                }
                return null;
            }

            if (this.cb.onBeforeMutate) this.cb.onBeforeMutate();
            const weight = customWeight !== undefined ? customWeight : this.getDefaultWeight();
            const edge = this.cy.add({
                group: 'edges',
                data: {
                    id: `e-${s}-${t}`,
                    source: s,
                    target: t,
                    weight: weight
                }
            });
            if (this.cb.onSyncUI) this.cb.onSyncUI();
            return edge;
        }

        removeNode(nodeId) {
            const node = this.cy.$id(String(nodeId));
            if (!node.length) return false;
            if (this.cb.onBeforeMutate) this.cb.onBeforeMutate();
            this.selectedSubgraph.delete(String(nodeId));
            this.cy.remove(node);
            if (this.cb.onSyncUI) this.cb.onSyncUI();
            return true;
        }

        removeEdge(edgeId) {
            const edge = this.cy.$id(String(edgeId));
            if (!edge.length) return false;
            if (this.cb.onBeforeMutate) this.cb.onBeforeMutate();
            this.cy.remove(edge);
            if (this.cb.onSyncUI) this.cb.onSyncUI();
            return true;
        }

        setNodeColor(nodeOrId, colorName) {
            const node = typeof nodeOrId === 'string' ? this.cy.$id(nodeOrId) : nodeOrId;
            if (!node || !node.length) return;
            node.removeClass(COLOR_CLASSES.join(' '));
            if (colorName !== 'default') {
                node.addClass(`color-${colorName}`);
            }
            node.data('customColor', colorName);
        }

        // Seleção de Subgrafo por Laço (Lasso)
        selectSubgraph(nodeIds) {
            this.clearSubgraphSelection(true);
            const set = new Set((nodeIds || []).map(String));
            this.selectedSubgraph = set;

            set.forEach((id) => {
                this.cy.$id(id).addClass('lasso-selected');
            });

            // Destaca também as arestas do subgrafo induzido
            this.cy.edges().forEach((edge) => {
                if (set.has(edge.source().id()) && set.has(edge.target().id())) {
                    edge.addClass('lasso-edge-selected');
                }
            });

            if (this.cb.onSubgraphChange) {
                this.cb.onSubgraphChange(Array.from(set));
            }
        }

        clearSubgraphSelection(silent) {
            if (this.selectedSubgraph.size === 0 && !silent) return;
            this.selectedSubgraph.clear();
            this.cy.nodes().removeClass('lasso-selected');
            this.cy.edges().removeClass('lasso-edge-selected');
            if (!silent && this.cb.onSubgraphChange) {
                this.cb.onSubgraphChange([]);
            }
        }

        getSelectedSubgraphIds() {
            return Array.from(this.selectedSubgraph);
        }

        deleteSelectedSubgraph() {
            const ids = this.getSelectedSubgraphIds();
            if (ids.length === 0) return 0;
            if (this.cb.onBeforeMutate) this.cb.onBeforeMutate();
            ids.forEach((id) => {
                const n = this.cy.$id(id);
                if (n.length) this.cy.remove(n);
            });
            this.clearSubgraphSelection(false);
            if (this.cb.onSyncUI) this.cb.onSyncUI();
            return ids.length;
        }

        panBy(dx, dy) {
            const pan = this.cy.pan();
            this.cy.pan({ x: pan.x + dx, y: pan.y + dy });
        }

        setCanvasNavigationLocked(locked) {
            const isLocked = Boolean(locked);
            this.cy.userPanningEnabled(!isLocked);
            this.cy.autoungrabify(isLocked);
        }
    }

    global.SGD.GraphEditor = GraphEditor;
})(window);
