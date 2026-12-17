/* ==========================================================================
   SGD — Caminho Mínimo / Bellman-Ford (algoritmos/bellman-ford.js)
   Suporta pesos negativos, parada antecipada e detecção + reconstrução de
   ciclos negativos na iteração |V|.
   Complexidade: O(|V| * |E|).
   ========================================================================== */

(function (global) {
    'use strict';

    global.SGD = global.SGD || {};
    global.SGD.Algoritmos = global.SGD.Algoritmos || {};

    function executarBellmanFord(edgesList, nodeIds, startId, findEdgeId, options) {
        const { cloneObj, roundWeight, formatEdgeRef } = global.SGD.AlgoUtils;
        const opts = options || {};
        const isDirected = Boolean(opts.isDirected);
        const isWeighted = Boolean(opts.isWeighted);
        const targetId = opts.targetId && nodeIds.includes(opts.targetId) ? opts.targetId : null;
        const edgeWord = isDirected ? 'arco' : 'aresta';

        const relaxList = [];
        (edgesList || []).forEach((e) => {
            const w = isWeighted && Number.isFinite(Number(e.weight)) ? roundWeight(Number(e.weight)) : 1;
            relaxList.push({ u: e.source, v: e.target, edgeId: e.id, w: w });
            if (!isDirected && e.source !== e.target) {
                relaxList.push({ u: e.target, v: e.source, edgeId: e.id, w: w });
            }
        });

        relaxList.sort((a, b) => (Number(a.u) - Number(b.u)) || (Number(a.v) - Number(b.v)));

        const maxPasses = Math.max(0, nodeIds.length - 1);
        const snapshots = [];
        const cor = {}; // Branco = ∞, Cinza = relaxado, Preto = ótimo convergido
        const pi = {};
        const d = {};

        nodeIds.forEach((id) => {
            cor[id] = 'Branco';
            pi[id] = null;
            d[id] = null;
        });

        const buildPassChips = (activePass, cycleError) => {
            const chips = [];
            for (let k = 1; k <= maxPasses; k++) {
                chips.push({
                    label: `#${k}`,
                    active: activePass === k,
                    danger: false
                });
            }
            chips.push({
                label: 'Ciclo',
                active: activePass === 'cycle',
                danger: Boolean(cycleError)
            });
            return chips;
        };

        const buildEdgeStates = (pathEdgeSet, negCycleEdgeSet) => {
            const states = {};
            nodeIds.forEach((v) => {
                if (pi[v] !== null) {
                    const eId = findEdgeId(pi[v], v);
                    if (eId) states[eId] = 'tree';
                }
            });
            if (pathEdgeSet) {
                pathEdgeSet.forEach((eId) => {
                    states[eId] = 'path';
                });
            }
            if (negCycleEdgeSet) {
                negCycleEdgeSet.forEach((eId) => {
                    states[eId] = 'neg-cycle';
                });
            }
            return states;
        };

        const pushSnapshot = (description, optsSnap) => {
            const s = optsSnap || {};
            snapshots.push({
                algorithm: 'BELLMAN_FORD',
                stepIndex: snapshots.length,
                nodeIds: nodeIds.slice(),
                cor: cloneObj(cor),
                pi: cloneObj(pi),
                d: cloneObj(d),
                f: null,
                queueOrStack: buildPassChips(s.activePass, s.isDanger),
                activeNode: s.activeNode !== undefined ? s.activeNode : null,
                changedNodes: s.changedNodes ? s.changedNodes.slice() : [],
                edgeStates: buildEdgeStates(s.pathEdgeSet, s.negCycleEdgeSet),
                activeEdge: s.activeEdge || null,
                pathNodes: s.pathNodes ? s.pathNodes.slice() : [],
                negCycleNodes: s.negCycleNodes ? s.negCycleNodes.slice() : [],
                isDanger: Boolean(s.isDanger),
                description: description
            });
        };

        pushSnapshot(
            `Estado inicial: todos os nós começam com $d[v] = \\infty$ e $\\pi[v] = \\varnothing$ (máximo de $|V|-1 = ${maxPasses}$ iterações).`,
            { activePass: null }
        );

        d[startId] = 0;
        cor[startId] = 'Cinza';

        pushSnapshot(
            `Inicializando origem \`${startId}\` com $d[${startId}] = 0$.`,
            { activePass: null, activeNode: startId, changedNodes: [startId] }
        );

        let convergedEarly = false;

        for (let pass = 1; pass <= maxPasses; pass++) {
            let relaxCount = 0;

            relaxList.forEach((item) => {
                const { u, v, edgeId, w } = item;
                if (d[u] === null) return;

                const candidate = roundWeight(d[u] + w);
                if (d[v] === null || candidate < d[v]) {
                    const oldText = d[v] === null ? '\\infty' : String(d[v]);
                    const eRef = formatEdgeRef(u, v, isDirected);
                    d[v] = candidate;
                    pi[v] = u;
                    cor[v] = 'Cinza';
                    relaxCount++;

                    pushSnapshot(
                        `Iteração ${pass}/${maxPasses} · Relaxando ${edgeWord} ${eRef} ($w = ${w}$): $d[${u}] + w = ${d[u]} + (${w}) = ${candidate} < ${oldText}$ → $d[${v}] = ${candidate}$, $\\pi[${v}] = ${u}$.`,
                        { activePass: pass, activeNode: v, changedNodes: [v], activeEdge: edgeId }
                    );
                }
            });

            if (relaxCount === 0) {
                convergedEarly = true;
                pushSnapshot(
                    `Iteração ${pass}/${maxPasses}: nenhum relaxamento ocorreu — distâncias já convergiram (parada antecipada, sem ciclo negativo alcançável).`,
                    { activePass: pass }
                );
                break;
            } else {
                pushSnapshot(
                    `Fim da iteração ${pass}/${maxPasses}: ${relaxCount} relaxamento(s) aplicado(s).`,
                    { activePass: pass }
                );
            }
        }

        // Verificação de ciclo negativo (iteração |V|), necessária quando não houve parada antecipada
        let negCycleDetected = false;
        if (!convergedEarly) {
            let witness = null;
            for (let i = 0; i < relaxList.length; i++) {
                const item = relaxList[i];
                if (d[item.u] !== null) {
                    const candidate = roundWeight(d[item.u] + item.w);
                    if (d[item.v] === null || candidate < d[item.v]) {
                        witness = item;
                        break;
                    }
                }
            }

            if (witness) {
                negCycleDetected = true;
                // Reconstrói o ciclo negativo caminhando |V| passos nos predecessores
                const piTrace = cloneObj(pi);
                piTrace[witness.v] = witness.u;

                let curr = witness.v;
                for (let i = 0; i < nodeIds.length; i++) {
                    if (piTrace[curr] === null || piTrace[curr] === undefined) break;
                    curr = piTrace[curr];
                }

                const cycleStart = curr;
                const cycleNodes = [cycleStart];
                const cycleEdges = new Set();
                let walker = piTrace[cycleStart];
                let steps = 0;
                while (walker !== null && walker !== undefined && walker !== cycleStart && steps <= nodeIds.length) {
                    cycleNodes.unshift(walker);
                    walker = piTrace[walker];
                    steps++;
                }

                // Monta arestas do ciclo na direção percorrida
                const fullCycle = cycleNodes.concat([cycleNodes[0]]);
                for (let i = 0; i < fullCycle.length - 1; i++) {
                    const eId = findEdgeId(fullCycle[i], fullCycle[i + 1]);
                    if (eId) cycleEdges.add(eId);
                }
                if (cycleEdges.size === 0 && witness.edgeId) {
                    cycleEdges.add(witness.edgeId);
                }

                const cycleSeq = fullCycle.join(' \\to ');
                const eRef = formatEdgeRef(witness.u, witness.v, isDirected);
                pushSnapshot(
                    `Ciclo negativo detectado na iteração $|V|$! ${isDirected ? 'O arco' : 'A aresta'} ${eRef} ($w = ${witness.w}$) ainda reduz $d[${witness.v}]$. Ciclo: $${cycleSeq}$ — caminhos mínimos indefinidos ($-\\infty$).`,
                    {
                        activePass: 'cycle',
                        activeNode: witness.v,
                        changedNodes: cycleNodes,
                        activeEdge: witness.edgeId,
                        negCycleNodes: cycleNodes,
                        negCycleEdgeSet: cycleEdges,
                        isDanger: true
                    }
                );
            } else {
                pushSnapshot(
                    'Verificação de ciclo negativo (iteração $|V|$): nenhuma aresta relaxou — grafo livre de ciclos negativos alcançáveis.',
                    { activePass: 'cycle' }
                );
            }
        }

        if (!negCycleDetected) {
            nodeIds.forEach((id) => {
                if (d[id] !== null) {
                    cor[id] = 'Preto';
                }
            });

            if (targetId) {
                if (d[targetId] !== null) {
                    const pathNodes = [];
                    const pathEdges = new Set();
                    let curr = targetId;
                    const guard = new Set();
                    while (curr !== null && !guard.has(curr)) {
                        guard.add(curr);
                        pathNodes.unshift(curr);
                        const prev = pi[curr];
                        if (prev !== null) {
                            const eId = findEdgeId(prev, curr);
                            if (eId) pathEdges.add(eId);
                        }
                        curr = prev;
                    }
                    const arrowSeq = pathNodes.join(' \\to ');
                    pushSnapshot(
                        `Bellman-Ford concluído! Caminho mínimo $${arrowSeq}$ com custo total $d[${targetId}] = ${d[targetId]}$.`,
                        {
                            activePass: 'cycle',
                            activeNode: targetId,
                            changedNodes: pathNodes,
                            pathNodes: pathNodes,
                            pathEdgeSet: pathEdges
                        }
                    );
                } else {
                    pushSnapshot(
                        `Bellman-Ford concluído: o destino \`${targetId}\` não é alcançável a partir de \`${startId}\` ($d[${targetId}] = \\infty$).`,
                        { activePass: 'cycle' }
                    );
                }
            } else {
                const unvisited = nodeIds.filter((id) => d[id] === null);
                if (unvisited.length > 0) {
                    pushSnapshot(
                        `Bellman-Ford concluído a partir de \`${startId}\`! Nós inalcançáveis: ${unvisited.join(', ')} ($d[v] = \\infty$).`,
                        { activePass: 'cycle' }
                    );
                } else {
                    pushSnapshot(
                        `Bellman-Ford concluído! Árvore de caminhos mínimos a partir de \`${startId}\` calculada para todos os $|V| = ${nodeIds.length}$ nós.`,
                        { activePass: 'cycle' }
                    );
                }
            }
        }

        return snapshots;
    }

    global.SGD.Algoritmos.bellmanFord = executarBellmanFord;
})(window);
