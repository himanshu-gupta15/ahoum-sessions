import django_filters
from django.db.models import Q

from .models import Session


class StableOrderingFilter(django_filters.OrderingFilter):
    """Breaks ties by id, so that items never repeat or vanish between pages."""

    def filter(self, qs, value):
        qs = super().filter(qs, value)
        return qs.order_by(*qs.query.order_by, "id") if value else qs


class SessionFilter(django_filters.FilterSet):
    search = django_filters.CharFilter(method="filter_search")
    category = django_filters.ChoiceFilter(choices=Session.Category.choices)
    min_price = django_filters.NumberFilter(field_name="price", lookup_expr="gte")
    max_price = django_filters.NumberFilter(field_name="price", lookup_expr="lte")
    available = django_filters.BooleanFilter(method="filter_available")
    ordering = StableOrderingFilter(fields=["starts_at", "price", "created_at", "duration_minutes"])

    class Meta:
        model = Session
        fields = ["category"]

    def filter_search(self, queryset, name, value):
        for word in value.split()[:8]:
            queryset = queryset.filter(
                Q(title__icontains=word)
                | Q(description__icontains=word)
                | Q(creator__name__icontains=word)
            )
        return queryset

    def filter_available(self, queryset, name, value):
        return queryset.bookable() if value else queryset
