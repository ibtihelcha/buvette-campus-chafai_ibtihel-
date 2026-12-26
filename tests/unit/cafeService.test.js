
const { createCafeService } = require('../../src/cafeteria/cafeService');

function createTestContext(overrides = {}) {
  const repository = {
    findCard: jest.fn().mockResolvedValue({
      email: 'sara@tn.com',
      balanceCents: 5000,
      promoUsed: false
    }),
    saveCard: jest.fn().mockResolvedValue(undefined),
    findDish: jest.fn().mockImplementation(async (id) => ({
      id,
      type: 'plat',
      priceCents: 1000,
      stock: 10
    })),
    placeOrder: jest.fn().mockResolvedValue({
      id: 1,
      totalCents: 1000
    }),
    findOrder: jest.fn().mockResolvedValue({
      id: 1,
      status: 'preparing',
      totalCents: 1000
    }),
    setStatus: jest.fn().mockResolvedValue(undefined),
    cancelOrder: jest.fn().mockResolvedValue(undefined),
    listOrdersByCard: jest.fn().mockResolvedValue([
      { id: 2, totalCents: 2000, status: 'preparing' },
      { id: 1, totalCents: 1000, status: 'served' }
    ])
  };

  const mailer = {
    send: jest.fn().mockResolvedValue(undefined)
  };

  Object.assign(repository, overrides.repository || {});
  Object.assign(mailer, overrides.mailer || {});

  const service = createCafeService({ repository, mailer });

  return { service, repository, mailer };
}

describe('Tests unitaires - BuvetteCampus', () => {

  // RG-01 : Gestion des e-mails

  describe('RG-01 - E-mail', () => {
    test('refuse un e-mail sans @', async () => {
      const { service, repository } = createTestContext();

      await expect(
        service.getCard({ email: 'sara.tn' })
      ).rejects.toMatchObject({ status: 400 });

      expect(repository.findCard).not.toHaveBeenCalled();
    });

    test('normalise un e-mail en minuscules', async () => {
      const { service, repository } = createTestContext();

      await service.getCard({ email: 'SARA@TN.COM' });

      expect(repository.findCard).toHaveBeenCalledWith('sara@tn.com');
    });

    test('refuse une carte inexistante avec le statut 404', async () => {
      const { service } = createTestContext({
        repository: {
          findCard: jest.fn().mockResolvedValue(null)
        }
      });

      await expect(
        service.getCard({ email: 'unknown@tn.com' })
      ).rejects.toMatchObject({ status: 404 });
    });
  });



  // RG-02 : Recharge de carte

  describe('RG-02 - Recharge', () => {
    test('accepte une recharge de 5 TND', async () => {
      const { service, repository } = createTestContext({
        repository: {
          findCard: jest.fn().mockResolvedValue({
            email: 'sara@tn.com',
            balanceCents: 1000,
            promoUsed: false
          })
        }
      });

      await service.topUp({
        email: 'sara@tn.com',
        amount: 5
      });

      expect(repository.saveCard).toHaveBeenCalledWith({
        email: 'sara@tn.com',
        balanceCents: 1500,
        promoUsed: false
      });
    });

    test('accepte une recharge de 20 TND', async () => {
      const { service, repository } = createTestContext({
        repository: {
          findCard: jest.fn().mockResolvedValue({
            email: 'sara@tn.com',
            balanceCents: 1000,
            promoUsed: false
          })
        }
      });

      await service.topUp({
        email: 'sara@tn.com',
        amount: 20
      });

      expect(repository.saveCard).toHaveBeenCalledWith({
        email: 'sara@tn.com',
        balanceCents: 3000,
        promoUsed: false
      });
    });

    test('refuse une recharge inférieure à 5 TND', async () => {
      const { service } = createTestContext();

      await expect(
        service.topUp({ email: 'sara@tn.com', amount: 4 })
      ).rejects.toMatchObject({ status: 400 });
    });

    test('refuse une recharge supérieure à 20 TND', async () => {
      const { service } = createTestContext();

      await expect(
        service.topUp({ email: 'sara@tn.com', amount: 21 })
      ).rejects.toMatchObject({ status: 400 });
    });

    test('refuse une recharge qui dépasse le plafond de 50 TND', async () => {
      const { service } = createTestContext({
        repository: {
          findCard: jest.fn().mockResolvedValue({
            email: 'sara@tn.com',
            balanceCents: 4500,
            promoUsed: false
          })
        }
      });

      await expect(
        service.topUp({ email: 'sara@tn.com', amount: 10 })
      ).rejects.toMatchObject({ status: 409 });
    });
  });


  // RG-03 : Validation des commandes


describe('RG-03 - Commande', () => {
  test('refuse une commande vide', async () => {
    const { service } = createTestContext();

    await expect(
      service.placeOrder({
        email: 'sara@tn.com',
        items: []
      })
    ).rejects.toMatchObject({ status: 400 });
  });

  test('refuse une quantité égale à zéro', async () => {
    const { service } = createTestContext();

    await expect(
      service.placeOrder({
        email: 'sara@tn.com',
        items: [{ dishId: 1, quantity: 0 }]
      })
    ).rejects.toMatchObject({ status: 400 });
  });

  test('refuse une quantité non entière', async () => {
    const { service } = createTestContext();

    await expect(
      service.placeOrder({
        email: 'sara@tn.com',
        items: [{ dishId: 1, quantity: 1.5 }]
      })
    ).rejects.toMatchObject({ status: 400 });
  });

  test('refuse plus de 5 articles au total', async () => {
    const { service } = createTestContext({
      repository: {
        findDish: jest.fn().mockResolvedValue({
          id: 1,
          type: 'food',
          priceCents: 500,
          stock: 10
        })
      }
    });

    await expect(
      service.placeOrder({
        email: 'sara@tn.com',
        items: [{ dishId: 1, quantity: 6 }]
      })
    ).rejects.toMatchObject({ status: 400 });
  });

  test('refuse deux fois le même plat dans une commande', async () => {
    const { service } = createTestContext();

    await expect(
      service.placeOrder({
        email: 'sara@tn.com',
        items: [
          { dishId: 1, quantity: 1 },
          { dishId: 1, quantity: 2 }
        ]
      })
    ).rejects.toMatchObject({ status: 400 });
  });
});

  // RG-04 : Vérification du stock

  describe('RG-04 - Stock', () => {
    test('refuse un plat inexistant', async () => {
      const { service } = createTestContext({
        repository: {
          findDish: jest.fn().mockResolvedValue(null)
        }
      });

      await expect(
        service.placeOrder({
          email: 'sara@tn.com',
          items: [{ dishId: 99, quantity: 1 }]
        })
      ).rejects.toMatchObject({ status: 404 });
    });

    test('accepte une quantité égale au stock disponible', async () => {
      const { service, repository } = createTestContext({
        repository: {
          findDish: jest.fn().mockResolvedValue({
            id: 1,
            type: 'plat',
            priceCents: 1000,
            stock: 1
          })
        }
      });

      await service.placeOrder({
        email: 'sara@tn.com',
        items: [{ dishId: 1, quantity: 1 }]
      });

      expect(repository.placeOrder).toHaveBeenCalled();
    });

    test('refuse une quantité supérieure au stock', async () => {
      const { service } = createTestContext({
        repository: {
          findDish: jest.fn().mockResolvedValue({
            id: 1,
            type: 'plat',
            priceCents: 1000,
            stock: 1
          })
        }
      });

      await expect(
        service.placeOrder({
          email: 'sara@tn.com',
          items: [{ dishId: 1, quantity: 2 }]
        })
      ).rejects.toMatchObject({ status: 409 });
    });
  });

  // RG-06 : Code promotionnel

  describe('RG-06 - Code promotionnel', () => {
    test('refuse un code promotionnel inconnu', async () => {
      const { service } = createTestContext();

      await expect(
        service.placeOrder({
          email: 'sara@tn.com',
          items: [{ dishId: 1, quantity: 1 }],
          promoCode: 'INVALID'
        })
      ).rejects.toMatchObject({ status: 400 });
    });

    test('refuse un code promotionnel déjà utilisé', async () => {
      const { service } = createTestContext({
        repository: {
          findCard: jest.fn().mockResolvedValue({
            email: 'sara@tn.com',
            balanceCents: 5000,
            promoUsed: true
          })
        }
      });

      await expect(
        service.placeOrder({
          email: 'sara@tn.com',
          items: [{ dishId: 1, quantity: 1 }],
          promoCode: 'ETU10'
        })
      ).rejects.toMatchObject({ status: 400 });
    });
  });

  // RG-07 : Paiement

  describe('RG-07 - Solde', () => {
    test('refuse une commande si le solde est insuffisant', async () => {
      const { service, repository } = createTestContext({
        repository: {
          findCard: jest.fn().mockResolvedValue({
            email: 'sara@tn.com',
            balanceCents: 500,
            promoUsed: false
          })
        }
      });

      await expect(
        service.placeOrder({
          email: 'sara@tn.com',
          items: [{ dishId: 1, quantity: 1 }]
        })
      ).rejects.toMatchObject({ status: 409 });

      expect(repository.placeOrder).not.toHaveBeenCalled();
    });

    test('accepte une commande lorsque le solde est exactement suffisant', async () => {
      const { service, repository } = createTestContext({
        repository: {
          findCard: jest.fn().mockResolvedValue({
            email: 'sara@tn.com',
            balanceCents: 1000,
            promoUsed: false
          })
        }
      });

      await service.placeOrder({
        email: 'sara@tn.com',
        items: [{ dishId: 1, quantity: 1 }]
      });

      expect(repository.placeOrder).toHaveBeenCalled();
    });
  });

  // RG-08 : Confirmation par e-mail

  describe('RG-08 - E-mail de confirmation', () => {
    test('envoie un e-mail après une commande réussie', async () => {
      const { service, mailer } = createTestContext();

      await service.placeOrder({
        email: 'sara@tn.com',
        items: [{ dishId: 1, quantity: 1 }]
      });

      expect(mailer.send).toHaveBeenCalled();
    });

    test('utilise le sujet de confirmation avec le numéro de commande', async () => {
      const { service, mailer } = createTestContext();

      await service.placeOrder({
        email: 'sara@tn.com',
        items: [{ dishId: 1, quantity: 1 }]
      });

      expect(mailer.send).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: 'Commande 1 confirmée'
        })
      );
    });

    test('ne bloque pas la commande si l’envoi de l’e-mail échoue', async () => {
      const { service } = createTestContext({
        mailer: {
          send: jest.fn().mockRejectedValue(new Error('Erreur SMTP'))
        }
      });

      const result = await service.placeOrder({
        email: 'sara@tn.com',
        items: [{ dishId: 1, quantity: 1 }]
      });

      expect(result.emailSent).toBe(false);
    });
  });

  // RG-09 : Service d'une commande

  describe('RG-09 - Statut de commande', () => {
    test('permet de servir une commande en préparation', async () => {
      const { service, repository } = createTestContext();

      const result = await service.serveOrder({ id: 1 });

      expect(result.status).toBe('served');
      expect(repository.setStatus).toHaveBeenCalledWith(1, 'served');
    });

    test('refuse de servir une commande déjà servie', async () => {
      const { service } = createTestContext({
        repository: {
          findOrder: jest.fn().mockResolvedValue({
            id: 1,
            status: 'served',
            totalCents: 1000
          })
        }
      });

      await expect(
        service.serveOrder({ id: 1 })
      ).rejects.toMatchObject({ status: 409 });
    });

    test('refuse une commande inexistante', async () => {
      const { service } = createTestContext({
        repository: {
          findOrder: jest.fn().mockResolvedValue(null)
        }
      });

      await expect(
        service.serveOrder({ id: 99 })
      ).rejects.toMatchObject({ status: 404 });
    });
  });

  // RG-10 : Annulation d'une commande

  describe('RG-10 - Annulation', () => {
    test('permet d’annuler une commande en préparation', async () => {
      const { service, repository } = createTestContext();

      const result = await service.cancelOrder({ id: 1 });

      expect(result.status).toBe('cancelled');
      expect(repository.cancelOrder).toHaveBeenCalledWith(1);
    });

    test('refuse d’annuler une commande déjà servie', async () => {
      const { service } = createTestContext({
        repository: {
          findOrder: jest.fn().mockResolvedValue({
            id: 1,
            status: 'served',
            totalCents: 1000
          })
        }
      });

      await expect(
        service.cancelOrder({ id: 1 })
      ).rejects.toMatchObject({ status: 409 });
    });

    test('refuse d’annuler une commande déjà annulée', async () => {
      const { service } = createTestContext({
        repository: {
          findOrder: jest.fn().mockResolvedValue({
            id: 1,
            status: 'cancelled',
            totalCents: 1000
          })
        }
      });

      await expect(
        service.cancelOrder({ id: 1 })
      ).rejects.toMatchObject({ status: 409 });
    });
  });

  // RG-11 : Historique des commandes

  describe('RG-11 - Historique', () => {
    test('retourne les commandes de la carte', async () => {
      const { service } = createTestContext();

      const orders = await service.listOrders({
        email: 'sara@tn.com'
      });

      expect(orders).toHaveLength(2);
    });

    test('retourne les commandes avec leur identifiant, total et statut', async () => {
      const { service } = createTestContext();

      const orders = await service.listOrders({
        email: 'sara@tn.com'
      });

      expect(orders[0]).toEqual({
        id: 2,
        total: 20,
        status: 'preparing'
      });
    });
  });

});
