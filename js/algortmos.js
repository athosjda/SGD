/* ==========================================================================
   SGD — Motor Determinístico de Algoritmos em Grafos (BFS & DFS)
   Suporta grafos não direcionados, dígrafos (direcionados), laços e pesos.
   Cada passo gera um snapshot completo e imutável para navegação livre
   entre Ant e Prox sem perda ou conflito de cores.
   ========================================================================== */

let matrizEstado = [];

function cloneObj(obj) {
    return Object.assign({}, obj);
}

function formatEdgeRef(u, v, isDirected) {
    return isDirected ? `$(${u} \\to ${v})$` : `$(${u}, ${v})$`;
}

function formatWeightSuffix(edgeId, options) {
    if (!options || !options.isWeighted || !edgeId || typeof options.getEdgeWeight !== 'function') {
        return '';
    }
    const w = options.getEdgeWeight(edgeId);
    if (w === undefined || w === null) return '';
    return ` ($w = ${w}$)`;
}

/**
 * Executa Busca em Largura (BFS) e retorna a lista completa de snapshots.
 */
function executarBFS(adj, nodeIds, startId, findEdgeId, options) {
    const opts = options || {};
    const isDirected = Boolean(opts.isDirected);
    const edgeWord = isDirected ? 'arco' : 'aresta';

    const snapshots = [];
    const cor = {};
    const pi = {};
    const d = {};
    const edgeStates = {};
    const queue = [];

    nodeIds.forEach((id) => {
        cor[id] = 'Branco';
        pi[id] = null;
        d[id] = null;
    });

    const pushSnapshot = (description, activeNode, changedNodes, activeEdge) => {
        snapshots.push({
            algorithm: 'BFS',
            stepIndex: snapshots.length,
            nodeIds: nodeIds.slice(),
            cor: cloneObj(cor),
            pi: cloneObj(pi),
            d: cloneObj(d),
            f: null,
            queueOrStack: queue.slice(),
            activeNode: activeNode !== undefined ? activeNode : null,
            changedNodes: changedNodes ? changedNodes.slice() : [],
            edgeStates: cloneObj(edgeStates),
            activeEdge: activeEdge || null,
            description: description
        });
    };

    pushSnapshot(
        'Estado inicial: todos os nós começam Brancos (não visitados) com $d[v] = \\infty$ e $\\pi[v] = \\varnothing$.',
        null,
        [],
        null
    );

    cor[startId] = 'Cinza';
    d[startId] = 0;
    queue.push(startId);

    pushSnapshot(
        `Nó inicial \`${startId}\` descoberto (Cinza) com $d[${startId}] = 0$ e inserido na fila.`,
        startId,
        [startId],
        null
    );

    while (queue.length > 0) {
        const v = queue[0];
        const neighbors = adj[v] || [];

        neighbors.forEach((w) => {
            const edgeId = findEdgeId(v, w);
            const wSuffix = formatWeightSuffix(edgeId, opts);
            const eRef = formatEdgeRef(v, w, isDirected);

            if (cor[w] === 'Branco') {
                if (edgeId) {
                    edgeStates[edgeId] = 'tree';
                }
                cor[w] = 'Cinza';
                pi[w] = v;
                d[w] = d[v] + 1;
                queue.push(w);

                pushSnapshot(
                    `Explorando \`${v}\`: vizinho \`${w}\` descoberto via ${edgeWord} ${eRef}${wSuffix} com $\\pi[${w}] = ${v}$ e $d[${w}] = ${d[w]}$.`,
                    w,
                    [w],
                    edgeId
                );
            } else if (edgeId && !edgeStates[edgeId]) {
                if (w === v) {
                    edgeStates[edgeId] = 'cycle';
                    pushSnapshot(
                        `Explorando \`${v}\`: laço ${eRef}${wSuffix} detectado (ciclo de comprimento 1).`,
                        v,
                        [],
                        edgeId
                    );
                } else if (cor[w] === 'Cinza' && (isDirected || pi[v] !== w)) {
                    edgeStates[edgeId] = 'cycle';
                    pushSnapshot(
                        `Explorando \`${v}\`: vizinho \`${w}\` já está na fila (Cinza) — ${edgeWord} ${eRef}${wSuffix} forma ciclo/cruzamento.`,
                        v,
                        [],
                        edgeId
                    );
                } else if (isDirected && cor[w] === 'Preto') {
                    edgeStates[edgeId] = 'cross';
                    pushSnapshot(
                        `Explorando \`${v}\`: arco ${eRef}${wSuffix} aponta para \`${w}\` já finalizado (Preto).`,
                        v,
                        [],
                        edgeId
                    );
                }
            }
        });

        cor[v] = 'Preto';
        queue.shift();

        pushSnapshot(
            `Todos os ${isDirected ? 'arcos de saída' : 'vizinhos'} de \`${v}\` foram verificados. Nó \`${v}\` finalizado (Preto) e removido da fila.`,
            v,
            [v],
            null
        );
    }

    const unvisited = nodeIds.filter((id) => cor[id] === 'Branco');
    if (unvisited.length > 0) {
        pushSnapshot(
            `BFS concluído! Nós não alcançáveis a partir de \`${startId}\`: ${unvisited.join(', ')} ($d[v] = \\infty$).`,
            null,
            [],
            null
        );
    } else {
        pushSnapshot(
            `BFS concluído a partir de \`${startId}\`! Todos os $|V| = ${nodeIds.length}$ nós foram visitados.`,
            null,
            [],
            null
        );
    }

    return snapshots;
}

/**
 * Executa Busca em Profundidade (DFS) e retorna a lista completa de snapshots.
 */
function executarDFS(adj, nodeIds, startId, findEdgeId, options) {
    const opts = options || {};
    const isDirected = Boolean(opts.isDirected);
    const edgeWord = isDirected ? 'arco' : 'aresta';

    const snapshots = [];
    const cor = {};
    const pi = {};
    const d = {};
    const f = {};
    const edgeStates = {};
    const callStack = [];
    let tempo = 0;

    nodeIds.forEach((id) => {
        cor[id] = 'Branco';
        pi[id] = null;
        d[id] = null;
        f[id] = null;
    });

    const pushSnapshot = (description, activeNode, changedNodes, activeEdge) => {
        snapshots.push({
            algorithm: 'DFS',
            stepIndex: snapshots.length,
            nodeIds: nodeIds.slice(),
            cor: cloneObj(cor),
            pi: cloneObj(pi),
            d: cloneObj(d),
            f: cloneObj(f),
            queueOrStack: callStack.slice(),
            activeNode: activeNode !== undefined ? activeNode : null,
            changedNodes: changedNodes ? changedNodes.slice() : [],
            edgeStates: cloneObj(edgeStates),
            activeEdge: activeEdge || null,
            description: description
        });
    };

    pushSnapshot(
        'Estado inicial: todos os nós começam Brancos com tempos $d[v]$ e $f[v]$ indefinidos.',
        null,
        [],
        null
    );

    function visitar(v, parent, incomingEdgeId) {
        tempo += 1;
        d[v] = tempo;
        cor[v] = 'Cinza';
        callStack.push(v);

        if (parent === null) {
            pushSnapshot(
                `Iniciando DFS no nó \`${v}\` (Cinza) no instante $d[${v}] = ${tempo}$.`,
                v,
                [v],
                null
            );
        } else {
            const wSuffix = formatWeightSuffix(incomingEdgeId, opts);
            pushSnapshot(
                `Descendo de \`${parent}\` para \`${v}\`${wSuffix} (Cinza): $\\pi[${v}] = ${parent}$ e $d[${v}] = ${tempo}$.`,
                v,
                [v],
                incomingEdgeId
            );
        }

        const neighbors = adj[v] || [];
        neighbors.forEach((w) => {
            const edgeId = findEdgeId(v, w);
            const wSuffix = formatWeightSuffix(edgeId, opts);
            const eRef = formatEdgeRef(v, w, isDirected);

            if (cor[w] === 'Branco') {
                if (edgeId) {
                    edgeStates[edgeId] = 'tree';
                }
                pi[w] = v;
                visitar(w, v, edgeId);
            } else if (edgeId && !edgeStates[edgeId]) {
                if (cor[w] === 'Cinza' && (isDirected || w !== parent)) {
                    edgeStates[edgeId] = 'cycle';
                    const loopMsg = w === v
                        ? `Nó \`${v}\` possui laço ${eRef}${wSuffix} — ${edgeWord} de retorno (ciclo de comprimento 1).`
                        : `Nó \`${v}\` encontrou ancestral \`${w}\` ativo (Cinza) — ${edgeWord} ${eRef}${wSuffix} é de retorno (ciclo).`;
                    pushSnapshot(
                        loopMsg,
                        v,
                        [],
                        edgeId
                    );
                } else if (isDirected && cor[w] === 'Preto') {
                    edgeStates[edgeId] = 'cross';
                    const kind = d[v] < d[w] ? 'avanço' : 'cruzamento';
                    pushSnapshot(
                        `Nó \`${v}\` visitou \`${w}\` já finalizado (Preto) — arco ${eRef}${wSuffix} é de ${kind}.`,
                        v,
                        [],
                        edgeId
                    );
                }
            }
        });

        cor[v] = 'Preto';
        tempo += 1;
        f[v] = tempo;
        callStack.pop();

        pushSnapshot(
            `Nó \`${v}\` finalizado (Preto) em $f[${v}] = ${tempo}$. Retornando na pilha de chamadas.`,
            v,
            [v],
            null
        );
    }

    visitar(startId, null, null);

    // Visita componentes desconexos / não alcançáveis restantes
    nodeIds.forEach((id) => {
        if (cor[id] === 'Branco') {
            visitar(id, null, null);
        }
    });

    pushSnapshot(
        `DFS concluído! Todos os $|V| = ${nodeIds.length}$ nós foram explorados ($t_{\\text{total}} = ${tempo}$).`,
        null,
        [],
        null
    );

    return snapshots;
}

function roundWeight(val) {
    return Math.round(val * 1e6) / 1e6;
}

/**
 * Executa o algoritmo de Caminho Mínimo de Dijkstra (CLRS) e retorna
 * a lista completa de snapshots determinísticos para navegação Ant/Prox.
 * Requer pesos não negativos w(u, v) >= 0.
 */
function executarDijkstra(adj, nodeIds, startId, findEdgeId, options) {
    const opts = options || {};
    const isDirected = Boolean(opts.isDirected);
    const isWeighted = Boolean(opts.isWeighted);
    const targetId = opts.targetId && nodeIds.includes(opts.targetId) ? opts.targetId : null;
    const edgeWord = isDirected ? 'arco' : 'aresta';

    const getW = (edgeId) => {
        if (!isWeighted || !edgeId || typeof opts.getEdgeWeight !== 'function') return 1;
        const w = Number(opts.getEdgeWeight(edgeId));
        return Number.isFinite(w) ? roundWeight(w) : 1;
    };

    const snapshots = [];
    const cor = {};     // Branco = aberto (∞), Cinza = na fila Q (d < ∞), Preto = fechado (S)
    const pi = {};
    const d = {};
    const settled = new Set();

    nodeIds.forEach((id) => {
        cor[id] = 'Branco';
        pi[id] = null;
        d[id] = null;
    });

    const getQueueSnapshot = () => {
        return nodeIds
            .filter((id) => !settled.has(id) && d[id] !== null)
            .sort((a, b) => (d[a] - d[b]) || (Number(a) - Number(b)))
            .map((id) => ({ id: id, dist: d[id] }));
    };

    const buildEdgeStates = (rejectedEdgeId, pathEdgeSet) => {
        const states = {};
        nodeIds.forEach((v) => {
            if (pi[v] !== null) {
                const eId = findEdgeId(pi[v], v);
                if (eId) {
                    states[eId] = 'tree';
                }
            }
        });
        if (rejectedEdgeId && !states[rejectedEdgeId]) {
            states[rejectedEdgeId] = 'cycle';
        }
        if (pathEdgeSet) {
            pathEdgeSet.forEach((eId) => {
                states[eId] = 'path';
            });
        }
        return states;
    };

    const pushSnapshot = (description, activeNode, changedNodes, activeEdge, rejectedEdgeId, pathNodes, pathEdgeSet) => {
        snapshots.push({
            algorithm: 'DIJKSTRA',
            stepIndex: snapshots.length,
            nodeIds: nodeIds.slice(),
            cor: cloneObj(cor),
            pi: cloneObj(pi),
            d: cloneObj(d),
            f: null,
            queueOrStack: getQueueSnapshot(),
            activeNode: activeNode !== undefined ? activeNode : null,
            changedNodes: changedNodes ? changedNodes.slice() : [],
            edgeStates: buildEdgeStates(rejectedEdgeId, pathEdgeSet),
            activeEdge: activeEdge || null,
            pathNodes: pathNodes ? pathNodes.slice() : [],
            description: description
        });
    };

    pushSnapshot(
        `Estado inicial: todos os nós começam abertos com $d[v] = \\infty$ e $\\pi[v] = \\varnothing$.`,
        null,
        [],
        null,
        null
    );

    d[startId] = 0;
    cor[startId] = 'Cinza';

    pushSnapshot(
        `Inicializando origem \`${startId}\` com $d[${startId}] = 0$ na fila de prioridade $Q$.`,
        startId,
        [startId],
        null,
        null
    );

    let targetReached = false;

    while (true) {
        // EXTRACT-MIN(Q): seleciona nó não fechado com menor d[u]
        let u = null;
        let bestDist = Infinity;
        nodeIds.forEach((id) => {
            if (!settled.has(id) && d[id] !== null && d[id] < bestDist) {
                bestDist = d[id];
                u = id;
            }
        });

        if (u === null) break;

        settled.add(u);
        cor[u] = 'Preto';

        pushSnapshot(
            `Extraindo mínimo \`${u}\` de $Q$ ($d[${u}] = ${d[u]}$). Distância ótima de \`${u}\` finalizada ($${u} \\in S$).`,
            u,
            [u],
            null,
            null
        );

        if (targetId && u === targetId) {
            targetReached = true;
            break;
        }

        const neighbors = adj[u] || [];
        neighbors.forEach((v) => {
            if (settled.has(v)) return;

            const edgeId = findEdgeId(u, v);
            if (!edgeId) return;

            const w = getW(edgeId);
            const candidate = roundWeight(d[u] + w);
            const eRef = formatEdgeRef(u, v, isDirected);

            if (d[v] === null || candidate < d[v]) {
                const oldDistText = d[v] === null ? '\\infty' : String(d[v]);
                d[v] = candidate;
                pi[v] = u;
                cor[v] = 'Cinza';

                pushSnapshot(
                    `Relaxamento em ${edgeWord} ${eRef} ($w = ${w}$): $d[${u}] + w = ${d[u]} + ${w} = ${candidate} < ${oldDistText}$ → atualiza $d[${v}] = ${candidate}$ e $\\pi[${v}] = ${u}$.`,
                    v,
                    [v],
                    edgeId,
                    null
                );
            } else {
                pushSnapshot(
                    `Verificando ${edgeWord} ${eRef} ($w = ${w}$): $d[${u}] + w = ${candidate} \\ge d[${v}] = ${d[v]}$ — sem melhoria.`,
                    u,
                    [],
                    edgeId,
                    edgeId
                );
            }
        });
    }

    if (targetId) {
        if (targetReached || d[targetId] !== null) {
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
                `Dijkstra concluído! Caminho mínimo $${arrowSeq}$ com custo total $d[${targetId}] = ${d[targetId]}$.`,
                targetId,
                pathNodes,
                null,
                null,
                pathNodes,
                pathEdges
            );
        } else {
            pushSnapshot(
                `Dijkstra concluído: o destino \`${targetId}\` não é alcançável a partir de \`${startId}\` ($d[${targetId}] = \\infty$).`,
                null,
                [],
                null,
                null
            );
        }
    } else {
        const unvisited = nodeIds.filter((id) => d[id] === null);
        if (unvisited.length > 0) {
            pushSnapshot(
                `Dijkstra concluído a partir de \`${startId}\`! Nós inalcançáveis: ${unvisited.join(', ')} ($d[v] = \\infty$).`,
                null,
                [],
                null,
                null
            );
        } else {
            pushSnapshot(
                `Dijkstra concluído! Árvore de caminhos mínimos a partir de \`${startId}\` calculada para todos os $|V| = ${nodeIds.length}$ nós.`,
                null,
                [],
                null,
                null
            );
        }
    }

    return snapshots;
}

/**
 * Executa o algoritmo de Bellman-Ford (CLRS) com suporte a pesos negativos,
 * parada antecipada e detecção + reconstrução de ciclos negativos.
 * Complexidade: O(|V| * |E|).
 */
function executarBellmanFord(edgesList, nodeIds, startId, findEdgeId, options) {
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
                `Verificação de ciclo negativo (iteração $|V|$): nenhuma aresta relaxou — grafo livre de ciclos negativos alcançáveis.`,
                { activePass: 'cycle' }
            );
        }
    }

    if (!negCycleDetected) {
        // Marca todos os vértices alcançáveis como ótimos (Preto)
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

/**
 * Verificador polinomial de Atribuição de Papéis (Role Assignment).
 * Verifica se p: V_G -> V_R satisfaz p(N_G(v)) = N_R(p(v)) para todo v in V_G
 * (e opcionalmente sobrejetividade p(V_G) = V_R).
 * Complexidade: O(|V_G| + |E_G| + |V_R| + |E_R|).
 */
function verificarAtribuicaoPapeis(graphData, roleData, options) {
    const opts = options || {};
    const requireSurjective = opts.requireSurjective !== false;

    const nodeIds = graphData.nodeIds || [];
    const colors = graphData.colors || {};
    const adjG = graphData.adj || {};
    const edgesG = graphData.edges || [];

    const roleIds = roleData.roleIds || [];
    const adjR = roleData.adj || {};

    const roleSet = new Set(roleIds);
    const roleOrder = new Map(roleIds.map((r, i) => [r, i]));
    const sortRoles = (arr) => arr.slice().sort((a, b) => {
        const ia = roleOrder.has(a) ? roleOrder.get(a) : 99;
        const ib = roleOrder.has(b) ? roleOrder.get(b) : 99;
        return ia - ib || String(a).localeCompare(String(b));
    });

    const usedRoles = new Set();
    const rows = [];
    let validCount = 0;
    let invalidCount = 0;

    nodeIds.forEach((v) => {
        const pv = colors[v] || 'default';
        const inRoleGraph = roleSet.has(pv);
        if (inRoleGraph) {
            usedRoles.add(pv);
        }

        const observedSet = new Set();
        const neighbors = adjG[v] || [];
        neighbors.forEach((u) => {
            observedSet.add(colors[u] || 'default');
        });

        const expectedSet = new Set(inRoleGraph ? (adjR[pv] || []) : []);

        const observed = sortRoles(Array.from(observedSet));
        const expected = sortRoles(Array.from(expectedSet));
        const forbidden = observed.filter((c) => !expectedSet.has(c));
        const missing = expected.filter((c) => !observedSet.has(c));

        const valid = inRoleGraph && forbidden.length === 0 && missing.length === 0;
        if (valid) validCount++;
        else invalidCount++;

        rows.push({
            vertex: v,
            role: pv,
            inRoleGraph: inRoleGraph,
            observed: observed,
            expected: expected,
            forbidden: forbidden,
            missing: missing,
            valid: valid
        });
    });

    // Identifica arestas/arcos em G que violam o homomorfismo ({p(u), p(v)} ∉ E_R)
    const forbiddenEdgeIds = [];
    edgesG.forEach((e) => {
        const ps = colors[e.source] || 'default';
        const pt = colors[e.target] || 'default';
        const allowedFromS = roleSet.has(ps) && (adjR[ps] || []).includes(pt);
        if (!roleSet.has(ps) || !roleSet.has(pt) || !allowedFromS) {
            forbiddenEdgeIds.push(e.id);
        }
    });

    const unusedRoles = roleIds.filter((r) => !usedRoles.has(r));
    const isLocallyValid = invalidCount === 0;
    const isSurjective = unusedRoles.length === 0;
    const isValid = nodeIds.length > 0 && roleIds.length > 0 && isLocallyValid && (!requireSurjective || isSurjective);

    return {
        isValid: isValid,
        isLocallyValid: isLocallyValid,
        isSurjective: isSurjective,
        requireSurjective: requireSurjective,
        unusedRoles: unusedRoles,
        forbiddenEdgeIds: forbiddenEdgeIds,
        rows: rows,
        validCount: validCount,
        invalidCount: invalidCount
    };
}

