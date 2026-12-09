const { existsSync, readFileSync } = require('node:fs');
const path = require('node:path');
const { parseEnv } = require('node:util');
const express = require('express');
const axios = require('axios');

const envFile = path.join(__dirname, '.env');
const accessToken = existsSync(envFile)
    ? parseEnv(readFileSync(envFile, 'utf8')).HUBSPOT_ACCESS_TOKEN
    : undefined;

if (!accessToken) {
    console.error('Defina HUBSPOT_ACCESS_TOKEN no arquivo .env local.');
    process.exit(1);
}

const app = express();
const port = Number(process.env.PORT ?? 3000);
const projectsPath = '/crm/v3/objects/2-74475946';
const projectFields = ['name', 'fase', 'prioridade'];
const hubspot = axios.create({
    baseURL: 'https://api.hubapi.com',
    headers: { Authorization: `Bearer ${accessToken}` },
    timeout: 6000,
});

app.set('view engine', 'pug');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

app.get('/', async (req, res) => {
    const projects = [];
    let after;

    try {
        do {
            const { data } = await hubspot.get(projectsPath, {
                params: { properties: projectFields.join(','), limit: 100, after },
            });
            projects.push(...data.results.map((record) => record.properties));
            after = data.paging?.next?.after;
        } while (after);

        res.render('homepage', { projects });
    } catch (error) {
        console.error('Falha ao consultar projetos:', error.response?.status ?? error.code ?? error.name);
        res.status(502).render('homepage', {
            error: 'Não foi possível carregar os projetos da conta de teste.',
        });
    }
});

app.get('/update-cobj', (req, res) => {
    res.render('updates');
});

app.post('/update-cobj', async (req, res) => {
    const origin = req.get('origin');
    const localPort = req.socket.localPort;
    const localOrigins = [`http://127.0.0.1:${localPort}`, `http://localhost:${localPort}`];
    if (origin && !localOrigins.includes(origin)) {
        return res.sendStatus(403);
    }

    const values = Object.fromEntries(projectFields.map((field) => {
        const value = req.body?.[field];
        return [field, typeof value === 'string' ? value.trim() : ''];
    }));

    if (Object.values(values).some((value) => value === '')) {
        return res.status(400).render('updates', {
            values,
            error: 'Preencha Name, Fase e Prioridade.',
        });
    }

    try {
        await hubspot.post(projectsPath, { properties: values });
        return res.redirect(303, '/');
    } catch (error) {
        console.error('Falha ao cadastrar projeto:', error.response?.status ?? error.code ?? error.name);
        return res.status(502).render('updates', {
            values,
            error: 'Não foi possível confirmar o cadastro. Confira a tabela antes de tentar novamente.',
        });
    }
});

const server = app.listen(port, '127.0.0.1', () => {
    console.log(`Listening on http://127.0.0.1:${server.address().port}`);
});
