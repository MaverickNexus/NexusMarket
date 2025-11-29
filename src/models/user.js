// backend/src/models/User.js
import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import bcrypt from 'bcryptjs';

const User = sequelize.define('User', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  email: {
    type: DataTypes.STRING(255),
    allowNull: false,
    unique: {
      name: 'users_email_unique',
      msg: 'Пользователь с таким email уже существует'
    },
    validate: {
      isEmail: {
        msg: 'Некорректный формат email'
      },
      notEmpty: {
        msg: 'Email не может быть пустым'
      }
    },
    set(value) {
      this.setDataValue('email', value.toLowerCase().trim());
    }
  },
  username: {
    type: DataTypes.STRING(50),
    allowNull: false,
    unique: {
      name: 'users_username_unique',
      msg: 'Это имя пользователя уже занято'
    },
    validate: {
      notEmpty: {
        msg: 'Имя пользователя не может быть пустым'
      },
      len: {
        args: [3, 50],
        msg: 'Имя пользователя должно содержать от 3 до 50 символов'
      }
    },
    set(value) {
      this.setDataValue('username', value.trim());
    }
  },
  passwordHash: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  balance: {
    type: DataTypes.DECIMAL(15, 2),
    defaultValue: 10000.00,
    validate: {
      min: {
        args: [0],
        msg: 'Баланс не может быть отрицательным'
      }
    },
    get() {
      const value = this.getDataValue('balance');
      return value ? parseFloat(value) : 0;
    }
  },
  avatar: {
    type: DataTypes.STRING(500),
    allowNull: true,
    defaultValue: null
  },
  rating: {
    type: DataTypes.INTEGER,
    defaultValue: 1000,
    validate: {
      min: {
        args: [0],
        msg: 'Рейтинг не может быть отрицательным'
      }
    }
  },
  isVerified: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  isDemo: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  isAdmin: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  isActive: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  lastLoginAt: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  hooks: {
    beforeCreate: async (user) => {
      if (user.passwordHash) {
        user.passwordHash = await bcrypt.hash(user.passwordHash, 12);
      }
    },
    beforeUpdate: async (user) => {
      if (user.changed('passwordHash') && !user.passwordHash.startsWith('$2b$')) {
        user.passwordHash = await bcrypt.hash(user.passwordHash, 12);
      }
    }
  }
});

User.prototype.validatePassword = async function(password) {
  return await bcrypt.compare(password, this.passwordHash);
};

User.prototype.toJSON = function() {
  const values = { ...this.get() };
  delete values.passwordHash;
  return values;
};

export default User;