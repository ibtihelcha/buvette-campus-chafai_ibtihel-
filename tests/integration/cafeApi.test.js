
const { PostgreSqlContainer } = require('@testcontainers/postgresql');
const { Pool } = require('pg');
const request = require('supertest');

const { createApp } = require('../../src/app');
const { initDb } = require('../../src/db/init');

describe('Tests d’intégration API - BuvetteCampus', () => {
  let container;
  let pool;
  let app;

  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:16-alpine').start();

    pool = new Pool({
      host: container.getHost(),
      port: container.getPort(),
      user: container.getUsername(),
      password: container.getPassword(),
      database: container.getDatabase(),
    });

    await initDb(pool);
    app = createApp({ pool });
  }, 60000);

  beforeEach(async () => {
    await initDb(pool);
  });

  afterAll(async () => {
    if (pool) {
      await pool.end();
    }

    if (container) {
      await container.stop();
    }
  });

  test('GET /menu retourne les 4 plats enregistrés dans PostgreSQL', async () => {
    const response = await request(app).get('/menu');

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(4);

    expect(response.body[0]).toMatchObject({
      name: 'Sandwich thon',
      type: 'plat',
      price: 4,
      stock: 20,
    });
  });

  test('POST /cards/:email/topups crée et recharge une carte', async () => {
    const response = await request(app)
      .post('/cards/sara@tn.com/topups')
      .send({ amount: 10 });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      email: 'sara@tn.com',
      balance: 10,
    });

    const result = await pool.query(
      'SELECT balance FROM cards WHERE email = $1',
      ['sara@tn.com'],
    );

    expect(Number(result.rows[0].balance)).toBe(10);
  });

  test('POST /orders enregistre une commande et débite la carte', async () => {
    await pool.query(
      'INSERT INTO cards (email, balance) VALUES ($1, $2)',
      ['sara@tn.com', 20],
    );

    const response = await request(app)
      .post('/orders')
      .send({
        email: 'sara@tn.com',
        items: [{ dishId: 1, quantity: 2 }],
      });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      email: 'sara@tn.com',
      total: 8,
      status: 'preparing',
    });

    const card = await pool.query(
      'SELECT balance FROM cards WHERE email = $1',
      ['sara@tn.com'],
    );

    const dish = await pool.query(
      'SELECT stock FROM dishes WHERE id = 1',
    );

    const order = await pool.query(
      'SELECT * FROM orders WHERE id = $1',
      [response.body.id],
    );

    expect(Number(card.rows[0].balance)).toBe(12);
    expect(dish.rows[0].stock).toBe(18);
    expect(order.rows).toHaveLength(1);
  });

  test('DELETE /orders/:id annule une commande et rembourse la carte', async () => {
    await pool.query(
      'INSERT INTO cards (email, balance) VALUES ($1, $2)',
      ['sara@tn.com', 20],
    );

    const orderResponse = await request(app)
      .post('/orders')
      .send({
        email: 'sara@tn.com',
        items: [{ dishId: 1, quantity: 2 }],
      });

    const orderId = orderResponse.body.id;

    const response = await request(app).delete(`/orders/${orderId}`);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      id: orderId,
      status: 'cancelled',
    });

    const card = await pool.query(
      'SELECT balance FROM cards WHERE email = $1',
      ['sara@tn.com'],
    );

    const dish = await pool.query(
      'SELECT stock FROM dishes WHERE id = 1',
    );

    const order = await pool.query(
      'SELECT status FROM orders WHERE id = $1',
      [orderId],
    );

    expect(Number(card.rows[0].balance)).toBe(20);
    expect(dish.rows[0].stock).toBe(20);
    expect(order.rows[0].status).toBe('cancelled');
  });
});
