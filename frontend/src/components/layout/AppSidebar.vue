<template>
  <aside :class="[
    'fixed mt-16 flex flex-col lg:mt-0 top-0 px-5 left-0 bg-white dark:bg-gray-900 dark:border-gray-800 text-gray-900 h-screen transition-all duration-300 ease-in-out z-99999 border-r border-gray-200',
    {
      'lg:w-[290px]': isExpanded || isMobileOpen || isHovered,
      'lg:w-[90px]': !isExpanded && !isHovered,
      'translate-x-0 w-[290px]': isMobileOpen,
      '-translate-x-full': !isMobileOpen,
      'lg:translate-x-0': true,
    },
  ]" @mouseenter="!isExpanded && (isHovered = true)" @mouseleave="isHovered = false">
    <div :class="[
      'py-8 flex',
      !isExpanded && !isHovered ? 'lg:justify-center' : 'justify-start',
    ]">
      <router-link to="/">
        <img v-if="isExpanded || isHovered || isMobileOpen" class="dark:hidden" src="/images/logo/logo.svg" alt="Logo"
          width="150" height="40" />
        <img v-if="isExpanded || isHovered || isMobileOpen" class="hidden dark:block" src="/images/logo/logo-dark.svg"
          alt="Logo" width="150" height="40" />
        <img v-else src="/images/logo/logo-icon.svg" alt="Logo" width="32" height="32" />
      </router-link>
    </div>
    <div class="flex flex-col overflow-y-auto duration-300 ease-linear no-scrollbar">
      <nav class="mb-6">
        <div class="flex flex-col gap-4">
          <div v-for="(menuGroup, groupIndex) in menuGroups" :key="groupIndex">
            <h2 :class="[
              'mb-4 text-xs uppercase flex leading-[20px] text-gray-400',
              !isExpanded && !isHovered
                ? 'lg:justify-center'
                : 'justify-start',
            ]">
              <template v-if="isExpanded || isHovered || isMobileOpen">
                {{ menuGroup.title }}
              </template>
              <HorizontalDots v-else />
            </h2>
            <ul class="flex flex-col gap-4">
              <li v-for="(item, index) in menuGroup.items" :key="item.name">
                <button v-if="item.subItems" @click="toggleSubmenu(groupIndex, index)" :class="[
                  'menu-item group w-full',
                  {
                    'menu-item-active': isSubmenuOpen(groupIndex, index),
                    'menu-item-inactive': !isSubmenuOpen(groupIndex, index),
                  },
                  !isExpanded && !isHovered
                    ? 'lg:justify-center'
                    : 'lg:justify-start',
                ]">
                  <span :class="[
                    isSubmenuOpen(groupIndex, index)
                      ? 'menu-item-icon-active'
                      : 'menu-item-icon-inactive',
                  ]">
                    <component :is="item.icon" />
                  </span>
                  <span v-if="isExpanded || isHovered || isMobileOpen" class="menu-item-text">{{ item.name }}</span>
                  <ChevronDownIcon v-if="isExpanded || isHovered || isMobileOpen" :class="[
                    'ml-auto w-5 h-5 transition-transform duration-200',
                    {
                      'rotate-180 text-brand-500': isSubmenuOpen(
                        groupIndex,
                        index
                      ),
                    },
                  ]" />
                </button>
                <router-link v-else-if="item.path" :to="item.path" :class="[
                  'menu-item group',
                  {
                    'menu-item-active': isActive(item.path),
                    'menu-item-inactive': !isActive(item.path),
                  },
                ]">
                  <span :class="[
                    isActive(item.path)
                      ? 'menu-item-icon-active'
                      : 'menu-item-icon-inactive',
                  ]">
                    <component :is="item.icon" />
                  </span>
                  <span v-if="isExpanded || isHovered || isMobileOpen" class="menu-item-text">{{ item.name }}</span>
                </router-link>
                <transition @enter="startTransition" @after-enter="endTransition" @before-leave="startTransition"
                  @after-leave="endTransition">
                  <div v-show="isSubmenuOpen(groupIndex, index) &&
                    (isExpanded || isHovered || isMobileOpen)
                    ">
                    <ul class="mt-2 space-y-1 ml-9">
                      <li v-for="subItem in item.subItems" :key="subItem.name">
                        <router-link :to="subItem.path" :class="[
                          'menu-dropdown-item',
                          {
                            'menu-dropdown-item-active': isActive(
                              subItem.path
                            ),
                            'menu-dropdown-item-inactive': !isActive(
                              subItem.path
                            ),
                          },
                        ]">
                          {{ subItem.name }}
                          <span class="flex items-center gap-1 ml-auto">
                            <span :class="[
                              'menu-dropdown-badge',
                              {
                                'menu-dropdown-badge-active': isActive(
                                  subItem.path
                                ),
                                'menu-dropdown-badge-inactive': !isActive(
                                  subItem.path
                                ),
                              },
                            ]">
                              {{ $t('nav.new') }}
                            </span>
                          </span>
                        </router-link>
                      </li>
                    </ul>
                  </div>
                </transition>
              </li>
            </ul>
          </div>
        </div>
      </nav>
      <!-- legal links and cookie consent management (GDPR) -->
      <div
        v-if="isExpanded || isHovered || isMobileOpen"
        class="mt-auto mb-6 flex flex-col gap-1 border-t border-gray-200 pt-4 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400"
        data-testid="sidebar-legal"
      >
        <router-link to="/privacy-policy" class="hover:text-gray-700 dark:hover:text-gray-300">{{ $t('legal.privacyPolicy') }}</router-link>
        <router-link to="/cookie-policy" class="hover:text-gray-700 dark:hover:text-gray-300">{{ $t('legal.cookiePolicy') }}</router-link>
        <button type="button" class="text-left hover:text-gray-700 dark:hover:text-gray-300" @click="openPreferences">
          {{ $t('legal.cookieSettings') }}
        </button>
      </div>
      <SidebarWidget v-if="showTemplateMenu && (isExpanded || isHovered || isMobileOpen)" />
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";

import {
  GridIcon,
  CalenderIcon,
  PieChartIcon,
  ChevronDownIcon,
  HorizontalDots,
  PlugInIcon,
  InfoCircleIcon,
  UserGroupIcon,
} from "../../icons";
import SidebarWidget from "./SidebarWidget.vue";
import BoxCubeIcon from "@/icons/BoxCubeIcon.vue";
import { useSidebar } from "@/composables/useSidebar";
import { useConsent } from "@/services/consent";
import { currentRole } from "@/utils/role";
import { t } from "@/i18n";

const route = useRoute();

const { isExpanded, isMobileOpen, isHovered, openSubmenu } = useSidebar();
const { openPreferences } = useConsent();

// TailAdmin demo pages and old games are not shown to patients.
// They are enabled only by the VITE_SHOW_TEMPLATE_MENU=true variable.
const showTemplateMenu = import.meta.env.VITE_SHOW_TEMPLATE_MENU === "true";

interface MenuItem {
  icon?: unknown;
  name: string;
  path?: string;
  subItems?: { name: string; path: string; pro?: boolean }[];
}

const patientMenu: { title: string; items: MenuItem[] } = {
  get title() {
    return t("nav.menu");
  },
  items: [
    {
      icon: GridIcon,
      get name() {
        return t("nav.exercises");
      },
      path: "/exercises",
    },
    {
      icon: PlugInIcon,
      get name() {
        return t("nav.calibration");
      },
      path: "/calibration",
    },
    {
      icon: InfoCircleIcon,
      get name() {
        return t("nav.about");
      },
      path: "/about",
    },
  ],
};

const therapistMenu: { title: string; items: MenuItem[] } = {
  get title() {
    return t("nav.menu");
  },
  items: [
    {
      icon: UserGroupIcon,
      get name() {
        return t("therapist.patients.title");
      },
      path: "/therapist/patients",
    },
    patientMenu.items[patientMenu.items.length - 1],
  ],
};

const adminMenu: { title: string; items: MenuItem[] } = {
  get title() {
    return t("nav.menu");
  },
  items: [
    {
      icon: UserGroupIcon,
      get name() {
        return t("admin.users.title");
      },
      path: "/admin/users",
    },
    ...patientMenu.items,
  ],
};

const templateMenu: { title: string; items: MenuItem[] }[] = [
  {
    get title() {
      return t("nav.template");
    },
    items: [
      {
        icon: GridIcon,
        name: "Dashboard",
        subItems: [{ name: "Ecommerce", path: "/ecommerce", pro: false }],
      },
      {
        icon: CalenderIcon,
        name: "Calendar",
        path: "/calendar",
      },
      {
        icon: BoxCubeIcon,
        name: "Games",
        subItems: [
          { name: "Arkade 1", path: "/game/arkade" },
          { name: "Arkade 2", path: "/game/arkade2" },
        ],
      },
      {
        icon: PieChartIcon,
        name: "Charts",
        subItems: [
          { name: "Line Chart", path: "/line-chart", pro: false },
          { name: "Bar Chart", path: "/bar-chart", pro: false },
        ],
      },
      {
        icon: BoxCubeIcon,
        name: "Ui Elements",
        subItems: [
          { name: "Alerts", path: "/alerts", pro: false },
          { name: "Avatars", path: "/avatars", pro: false },
          { name: "Badge", path: "/badge", pro: false },
          { name: "Buttons", path: "/buttons", pro: false },
          { name: "Images", path: "/images", pro: false },
          { name: "Videos", path: "/videos", pro: false },
        ],
      },
    ],
  },
];

const role = currentRole();
const mainMenu = role === "SPECIALIST" ? therapistMenu : role === "ADMIN" ? adminMenu : patientMenu;
const menuGroups = showTemplateMenu ? [mainMenu, ...templateMenu] : [mainMenu];

const isActive = (path: string) => route.path === path;

const toggleSubmenu = (groupIndex: number, itemIndex: number) => {
  const key = `${groupIndex}-${itemIndex}`;
  openSubmenu.value = openSubmenu.value === key ? null : key;
};

const isAnySubmenuRouteActive = computed(() => {
  return menuGroups.some((group) =>
    group.items.some(
      (item) =>
        item.subItems && item.subItems.some((subItem) => isActive(subItem.path))
    )
  );
});

const isSubmenuOpen = (groupIndex: number, itemIndex: number) => {
  const key = `${groupIndex}-${itemIndex}`;
  return (
    openSubmenu.value === key ||
    (isAnySubmenuRouteActive.value &&
      menuGroups[groupIndex].items[itemIndex].subItems?.some((subItem) =>
        isActive(subItem.path)
      ))
  );
};

const startTransition = (el: Element | undefined) => {
  if (!el) return;

  const element = el as HTMLElement;
  element.style.height = "auto";
  const height = element.scrollHeight;
  element.style.height = "0px";
  // FIXME: search right type for el, with have property offsetHeight
  // element.offsetHeight; // force reflow
  element.style.height = `${height}px`;
};

const endTransition = (el: Element | undefined) => {
  if (el) {
    (el as HTMLElement).style.height = "";
  }
};
</script>
