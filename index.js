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
const formTitle = 'Update Custom Object Form | Integrating With HubSpot I Practicum';
const hubspot = axios.create({
    baseURL: 'https://api.hubapi.com',
    headers: { Authorization: `Bearer ${accessToken}` },
    timeout: 6000,
});

app.set('view engine', 'pug');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: false }));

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

        res.render('homepage', { projects, error: null });
    } catch (error) {
        console.error('Falha ao consultar projetos no HubSpot:', error.response?.status ?? error.code);
        res.status(502).render('homepage', {
            error: 'O HubSpot não retornou a lista de projetos. Tente novamente.',
        });
    }
});

app.get('/update-cobj', (req, res) => {
    res.render('updates', { title: formTitle, values: {}, error: null });
});

app.post('/update-cobj', async (req, res) => {
    const values = Object.fromEntries(projectFields.map((field) => {
        const value = req.body?.[field];
        return [field, typeof value === 'string' ? value.trim() : ''];
    }));

    if (Object.values(values).some((value) => value === '')) {
        return res.status(400).render('updates', {
            title: formTitle,
            values,
            error: 'Preencha Name, Fase e Prioridade para continuar.',
        });
    }

    try {
        await hubspot.post(projectsPath, { properties: values });
        res.redirect(303, '/');
    } catch (error) {
        console.error('Falha ao criar projeto no HubSpot:', error.response?.status ?? error.code);
        res.status(502).render('updates', {
            title: formTitle,
            values,
            error: 'O HubSpot não confirmou a criação. Confira a lista antes de tentar novamente.',
        });
    }
});

const server = app.listen(port, '127.0.0.1', () => {
    console.log(`Listening on http://127.0.0.1:${server.address().port}`);
});
