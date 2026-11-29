import React, { useState } from 'react';
import { View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  LayoutDashboard,
  List,
  Tag,
  Target,
  TrendingUp,
} from 'lucide-react-native';
import { FloatingTabBar } from '../components/navigation/FloatingTabBar';
import { DashboardScreen } from '../screens/Dashboard/DashboardScreen';
import { TransactionsScreen } from '../screens/Transactions/TransactionsScreen';
import { CategoriesScreen } from '../screens/Categories/CategoriesScreen';
import { GoalsScreen } from '../screens/Goals/GoalsScreen';
import { ReportsScreen } from '../screens/Reports/ReportsScreen';
import { ProfileScreen } from '../screens/Profile/ProfileScreen';
import { HelpCenterModal } from '../components/help/HelpCenterModal';

const Tab = createBottomTabNavigator();

export function TabNavigator({ navigationRef }: { navigationRef: any }) {
  const [helpVisible, setHelpVisible] = useState(false);

  return (
    <View style={{ flex: 1 }}>
    <Tab.Navigator
      tabBar={(props) => <FloatingTabBar {...props} onHelpPress={() => setHelpVisible(true)} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen
        name="Dashboard"
        options={{
          tabBarLabel: 'Início',
          tabBarIcon: ({ color, size }) => (
            <LayoutDashboard color={color} size={size} />
          ),
        }}
      >
        {({ navigation }) => (
          <DashboardScreen
            navigation={navigation}
            onHelpPress={() => setHelpVisible(true)}
          />
        )}
      </Tab.Screen>
      <Tab.Screen
        name="Transactions"
        component={TransactionsScreen}
        options={{
          tabBarLabel: 'Transações',
          tabBarIcon: ({ color, size }) => <List color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="Categories"
        component={CategoriesScreen}
        options={{
          tabBarLabel: 'Categorias',
          tabBarIcon: ({ color, size }) => <Tag color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="Goals"
        component={GoalsScreen}
        options={{
          tabBarLabel: 'Metas',
          tabBarIcon: ({ color, size }) => <Target color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="Reports"
        component={ReportsScreen}
        options={{
          tabBarLabel: 'Relatórios',
          tabBarIcon: ({ color, size }) => (
            <TrendingUp color={color} size={size} />
          ),
        }}
      />
      {/* Fora da barra: aberta pelo avatar do Dashboard */}
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
    <HelpCenterModal
      visible={helpVisible}
      onClose={() => setHelpVisible(false)}
      navigationRef={navigationRef}
    />
    </View>
  );
}
