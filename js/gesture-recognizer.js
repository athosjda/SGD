/* ==========================================================================
   SGD — Gesture Recognizer (js/gesture-recognizer.js)
   Reconhecimento geométrico puro de gestos à mão livre:
   - Toque rápido (tap)
   - Círculo à mão livre -> criar vértice
   - Traço entre dois vértices -> criar aresta
   - Curva que começa e termina no mesmo vértice -> criar laço (loop)
   - Contorno fechado (lasso) -> seleção de subgrafo
   - X (2 traços cruzados ou 1 traço auto-intersectante) -> excluir elemento
   ========================================================================== */

(function (global) {
    'use strict';

    global.SGD = global.SGD || {};

    function dist(a, b) {
        return Math.hypot(a.x - b.x, a.y - b.y);
    }

    function pathLength(points) {
        let len = 0;
        for (let i = 1; i < points.length; i++) {
            len += dist(points[i - 1], points[i]);
        }
        return len;
    }

    function boundingBox(points) {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        points.forEach((p) => {
            if (p.x < minX) minX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.x > maxX) maxX = p.x;
            if (p.y > maxY) maxY = p.y;
        });
        const width = maxX - minX;
        const height = maxY - minY;
        return {
            minX, minY, maxX, maxY, width, height,
            cx: (minX + maxX) / 2,
            cy: (minY + maxY) / 2,
            diag: Math.hypot(width, height)
        };
    }

    /**
     * Interseção exata entre dois segmentos AB e CD.
     * Retorna o ponto { x, y } se intersectam estritamente, ou null.
     */
    function segmentIntersection(a, b, c, d) {
        const rX = b.x - a.x;
        const rY = b.y - a.y;
        const sX = d.x - c.x;
        const sY = d.y - c.y;
        const denom = rX * sY - rY * sX;
        if (Math.abs(denom) < 1e-6) return null;

        const qpX = c.x - a.x;
        const qpY = c.y - a.y;
        const t = (qpX * sY - qpY * sX) / denom;
        const u = (qpX * rY - qpY * rX) / denom;

        if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
            return { x: a.x + t * rX, y: a.y + t * rY };
        }
        return null;
    }

    /**
     * Encontra a interseção principal entre dois traços (para gesto X de 2 traços).
     */
    function findTwoStrokeCrossing(strokeA, strokeB) {
        if (!strokeA || !strokeB || strokeA.length < 2 || strokeB.length < 2) return null;

        // Verifica que os dois traços possuem ângulo cruzado mínimo (>= ~20 graus)
        const dirA = {
            x: strokeA[strokeA.length - 1].x - strokeA[0].x,
            y: strokeA[strokeA.length - 1].y - strokeA[0].y
        };
        const dirB = {
            x: strokeB[strokeB.length - 1].x - strokeB[0].x,
            y: strokeB[strokeB.length - 1].y - strokeB[0].y
        };
        const magA = Math.hypot(dirA.x, dirA.y);
        const magB = Math.hypot(dirB.x, dirB.y);
        if (magA < 14 || magB < 14) return null;

        const sinAngle = Math.abs(dirA.x * dirB.y - dirA.y * dirB.x) / (magA * magB);
        if (sinAngle < 0.34) return null;

        for (let i = 1; i < strokeA.length; i++) {
            for (let j = 1; j < strokeB.length; j++) {
                const hit = segmentIntersection(strokeA[i - 1], strokeA[i], strokeB[j - 1], strokeB[j]);
                if (hit) return hit;
            }
        }
        return null;
    }

    /**
     * Encontra auto-interseção em um único traço (para X desenhado sem levantar a caneta).
     */
    function findSelfIntersection(points) {
        if (!points || points.length < 6) return null;
        for (let i = 1; i < points.length - 4; i++) {
            for (let j = i + 3; j < points.length; j++) {
                const hit = segmentIntersection(points[i - 1], points[i], points[j - 1], points[j]);
                if (hit) return hit;
            }
        }
        return null;
    }

    /**
     * Verifica se o traço é um círculo à mão livre.
     */
    function detectCircle(points) {
        if (!points || points.length < 8) return null;

        const bb = boundingBox(points);
        if (bb.width < 18 || bb.height < 18 || bb.diag < 26 || bb.diag > 280) {
            return null;
        }

        const aspect = Math.min(bb.width, bb.height) / Math.max(bb.width, bb.height);
        if (aspect < 0.45) return null;

        const len = pathLength(points);
        const closeDist = dist(points[0], points[points.length - 1]);
        if (closeDist > bb.diag * 0.58) return null;

        // Calcula centroide aproximado pelo bounding box e raios
        const cx = bb.cx;
        const cy = bb.cy;
        const radii = points.map((p) => Math.hypot(p.x - cx, p.y - cy));
        const meanR = radii.reduce((acc, r) => acc + r, 0) / radii.length;
        if (meanR < 9) return null;

        const variance = radii.reduce((acc, r) => acc + (r - meanR) * (r - meanR), 0) / radii.length;
        const relStd = Math.sqrt(variance) / meanR;
        if (relStd > 0.44) return null;

        // Soma da variação angular ao redor do centroide (precisa dar ao menos ~240°)
        let totalAngle = 0;
        for (let i = 1; i < points.length; i++) {
            const a1 = Math.atan2(points[i - 1].y - cy, points[i - 1].x - cx);
            const a2 = Math.atan2(points[i].y - cy, points[i].x - cx);
            let da = a2 - a1;
            while (da > Math.PI) da -= Math.PI * 2;
            while (da < -Math.PI) da += Math.PI * 2;
            totalAngle += da;
        }

        if (Math.abs(totalAngle) < Math.PI * 1.35) return null;
        if (len < meanR * 3.8) return null;

        return {
            type: 'circle',
            center: { x: cx, y: cy },
            radius: meanR
        };
    }

    /**
     * Teste ponto-em-polígono (ray casting) para seleção por laço (lasso).
     */
    function pointInPolygon(point, polygon) {
        let inside = false;
        for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
            const xi = polygon[i].x, yi = polygon[i].y;
            const xj = polygon[j].x, yj = polygon[j].y;

            const intersect = ((yi > point.y) !== (yj > point.y))
                && (point.x < ((xj - xi) * (point.y - yi)) / (yj - yi + 1e-9) + xi);
            if (intersect) inside = !inside;
        }
        return inside;
    }

    /**
     * Classifica um traço feito no modo de desenho livre (caneta / modo traço).
     * @param {Array<{x, y, pressure}>} points - pontos em coordenadas do container
     * @param {Object} editor - instância de GraphEditor para hit-testing
     */
    function classifyDrawStroke(points, editor) {
        if (!points || points.length === 0) return { type: 'none' };

        const first = points[0];
        const last = points[points.length - 1];
        const len = pathLength(points);
        const bb = boundingBox(points);

        const startHit = editor.hitTestNode(first.x, first.y, 12);
        const endHit = editor.hitTestNode(last.x, last.y, 14);

        // 1. Toque rápido (tap)
        if (len < 16 && bb.diag < 16) {
            return {
                type: 'tap',
                point: first,
                nodeId: startHit ? startHit.id : null
            };
        }

        // 2. Traço iniciando e terminando em vértices existentes -> Aresta ou Laço
        if (startHit && endHit) {
            if (startHit.id !== endHit.id) {
                return {
                    type: 'edge',
                    sourceId: startHit.id,
                    targetId: endHit.id
                };
            }

            // Mesmo nó: verifica se saiu do nó e retornou (curva de laço)
            let maxFromCenter = 0;
            points.forEach((p) => {
                const d = Math.hypot(p.x - startHit.renderedPos.x, p.y - startHit.renderedPos.y);
                if (d > maxFromCenter) maxFromCenter = d;
            });

            if (maxFromCenter > startHit.radius * 1.15 && len > startHit.radius * 2.2) {
                return {
                    type: 'loop',
                    nodeId: startHit.id
                };
            }

            return {
                type: 'tap',
                point: first,
                nodeId: startHit.id
            };
        }

        // 3. Círculo à mão livre no espaço livre -> Criar vértice
        const circle = detectCircle(points);
        if (circle) {
            // Se o círculo foi desenhado exatamente sobre um nó existente, ignora duplicata
            const centerHit = editor.hitTestNode(circle.center.x, circle.center.y, 0);
            if (!centerHit) {
                return circle;
            }
        }

        return { type: 'unknown' };
    }

    /**
     * Classifica um contorno de seleção por laço (lasso).
     */
    function classifyLasso(points, editor) {
        if (!points || points.length < 3) return { type: 'tap', point: points[0] };
        const len = pathLength(points);
        const bb = boundingBox(points);
        if (len < 32 || bb.diag < 22) {
            return { type: 'tap', point: points[0] };
        }

        const allNodes = editor.getAllNodesScreenPositions();
        const insideIds = [];
        allNodes.forEach((n) => {
            if (pointInPolygon(n.pos, points)) {
                insideIds.push(n.id);
            }
        });

        return {
            type: 'lasso',
            nodeIds: insideIds
        };
    }

    /**
     * Classifica um gesto de exclusão por X (2 traços cruzados ou 1 traço auto-intersectante).
     */
    function classifyErase(points, pendingStroke, editor) {
        if (!points || points.length < 2) return { type: 'none' };
        const len = pathLength(points);
        if (len < 14) return { type: 'none' };

        // 1. Verifica cruzamento com a 1ª perna pendente (X em 2 traços)
        if (pendingStroke && pendingStroke.length >= 2) {
            const cross = findTwoStrokeCrossing(pendingStroke, points);
            if (cross) {
                const target = editor.hitTestElement(cross.x, cross.y, 16);
                return {
                    type: 'erase-x',
                    point: cross,
                    target: target
                };
            }
        }

        // 2. Verifica X desenhado em traço único (auto-interseção)
        const selfCross = findSelfIntersection(points);
        if (selfCross) {
            const target = editor.hitTestElement(selfCross.x, selfCross.y, 16);
            if (target) {
                return {
                    type: 'erase-x',
                    point: selfCross,
                    target: target
                };
            }
        }

        // 3. Caso contrário, guarda como 1ª perna de um X (aguardando o traço cruzado)
        return {
            type: 'erase-pending',
            points: points
        };
    }

    global.SGD.GestureRecognizer = {
        classifyDrawStroke,
        classifyLasso,
        classifyErase,
        detectCircle,
        pointInPolygon
    };
})(window);
